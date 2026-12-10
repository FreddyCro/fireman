// 讀 mp4 的結構（ISO BMFF box），不解碼：只取驗證影片要用的欄位，測試不需要 ffmpeg。
// 只處理單一 h264 影像軌、version 0 的 box（ffmpeg 輸出的 mp4 都是這樣），其他情況直接丟錯。

interface Box {
  type: string;
  start: number;
  /** payload 起點（header 之後） */
  body: number;
  end: number;
}

const CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl']);

function boxes(buf: Buffer, start: number, end: number): Box[] {
  const out: Box[] = [];
  for (let p = start; p + 8 <= end; ) {
    let size = buf.readUInt32BE(p);
    const type = buf.toString('latin1', p + 4, p + 8);
    let body = p + 8;
    if (size === 1) {
      size = Number(buf.readBigUInt64BE(p + 8));
      body = p + 16;
    } else if (size === 0) size = end - p;
    out.push({ type, start: p, body, end: p + size });
    p += size;
  }
  return out;
}

export interface Mp4Info {
  /** 最上層 box 的順序（faststart：moov 在 mdat 前面） */
  topLevel: string[];
  tracks: { handler: string }[];
  codec: string;
  width: number;
  height: number;
  /** avcC 的 profile_idc（100 = High）與 level_idc（40 = 4.0） */
  profile: number;
  level: number;
  /** colr nclx：[primaries, transfer, matrix, fullRange]；沒有 colr 為 null */
  color: [number, number, number, boolean] | null;
  timescale: number;
  duration: number;
  /** stts 展開：每個 sample 的時長 */
  deltas: number[];
  sampleCount: number;
  /** stss 列出的 keyframe（1 起算）；沒有 stss 表示全部都是 keyframe，回傳 null */
  syncSamples: number[] | null;
}

export function readMp4(buf: Buffer): Mp4Info {
  const top = boxes(buf, 0, buf.length);
  const moov = top.find((b) => b.type === 'moov');
  if (!moov) throw new Error('沒有 moov');
  const traks = boxes(buf, moov.body, moov.end).filter((b) => b.type === 'trak');
  const find = (parent: Box, path: string[]): Box => {
    let cur = parent;
    for (const t of path) {
      const next = boxes(buf, cur.body, cur.end).find((b) => b.type === t);
      if (!next) throw new Error(`找不到 ${path.join('/')}`);
      cur = next;
    }
    return cur;
  };
  const tracks = traks.map((t) => {
    const hdlr = find(t, ['mdia', 'hdlr']);
    return { trak: t, handler: buf.toString('latin1', hdlr.body + 8, hdlr.body + 12) };
  });
  const video = tracks.filter((t) => t.handler === 'vide');
  if (video.length !== 1) throw new Error(`影像軌 ${video.length} 條`);
  const trak = video[0]!.trak;

  const mdhd = find(trak, ['mdia', 'mdhd']);
  if (buf[mdhd.body] !== 0) throw new Error('mdhd 不是 version 0');
  const stbl = find(trak, ['mdia', 'minf', 'stbl']);
  const kids = (b: Box) => boxes(buf, b.body, b.end);
  const child = (type: string) => kids(stbl).find((b) => b.type === type);

  // stsd：fullbox(4) + entry_count(4)，接著 sample entry；VisualSampleEntry 固定欄位 78 bytes 後是子 box
  const stsd = child('stsd')!;
  const entry = boxes(buf, stsd.body + 8, stsd.end)[0]!;
  const sub = boxes(buf, entry.body + 78, entry.end);
  const avcC = sub.find((b) => b.type === 'avcC');
  const colr = sub.find((b) => b.type === 'colr' && buf.toString('latin1', b.body, b.body + 4) === 'nclx');

  const stts = child('stts')!;
  const deltas: number[] = [];
  for (let i = 0, n = buf.readUInt32BE(stts.body + 4); i < n; i++) {
    const p = stts.body + 8 + i * 8;
    for (let k = buf.readUInt32BE(p); k > 0; k--) deltas.push(buf.readUInt32BE(p + 4));
  }
  const stss = child('stss');
  const syncSamples = stss
    ? Array.from({ length: buf.readUInt32BE(stss.body + 4) }, (_, i) => buf.readUInt32BE(stss.body + 8 + i * 4))
    : null;
  const stsz = child('stsz')!;

  return {
    topLevel: top.map((b) => b.type),
    tracks: tracks.map(({ handler }) => ({ handler })),
    codec: entry.type,
    width: buf.readUInt16BE(entry.body + 24),
    height: buf.readUInt16BE(entry.body + 26),
    profile: avcC ? buf[avcC.body + 1]! : -1,
    level: avcC ? buf[avcC.body + 3]! : -1,
    color: colr
      ? [buf.readUInt16BE(colr.body + 4), buf.readUInt16BE(colr.body + 6), buf.readUInt16BE(colr.body + 8), (buf[colr.body + 10]! & 0x80) !== 0]
      : null,
    timescale: buf.readUInt32BE(mdhd.body + 12),
    duration: buf.readUInt32BE(mdhd.body + 16),
    deltas,
    sampleCount: buf.readUInt32BE(stsz.body + 8),
    syncSamples,
  };
}
