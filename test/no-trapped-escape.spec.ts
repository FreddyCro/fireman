// 02「超哥故事」捲動動畫。設計見 architecture/archive/2026-11-16-no-trapped-escape-design.md，轉場見 architecture/no-trapped-escape-transitions.md
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import en from '../app/locales/en/section-no-trapped.json';
import zh from '../app/locales/zh/section-no-trapped.json';
import {
  ESCAPE_CAPTION_MIN_TOP,
  ESCAPE_CAPTION_PAD,
  ESCAPE_CAPTION_PC,
  ESCAPE_CUES,
  ESCAPE_MIDDLE_CUES,
  ESCAPE_MOB_GAP,
  ESCAPE_MOB_RUN_MIN_TOP,
  ESCAPE_PAD_GAP,
  ESCAPE_PC_COVER_CUES,
  ESCAPE_PC_COVER_MIN_TOP,
  ESCAPE_TEXT,
  ESCAPE_TRACK_VH,
  PAD_ILLUSTRATION_TOP,
  escapeCaptionAnchored,
  escapeCaptionBox,
  escapeCaptionText,
  escapeDeviceOf,
  escapeMobDesignBottom,
  escapeMobDesignTop,
  escapeMobOverlayY,
  escapePcCoverTop,
  escapeScene,
  type EscapeCue,
  type EscapeDevice,
  type EscapeLang,
} from '../app/utils/02.no-trapped/escape';
import { STAIR_EDGE } from '../app/utils/paper-scroll/edge-mask';
import { sampleColor } from '../app/utils/paper-scroll/keyframes';
import { fitTransform } from '../app/utils/paper-scroll/viewport';

const devices: EscapeDevice[] = ['pc', 'pad', 'mob'];

describe.each(devices)('escape 場景（%s）', (d) => {
  const scene = escapeScene(d);

  // cover 元素交叉淡化時直接把下一格疊上去（paper-scroll/scene.ts draw），來源必須不透明
  it('cover 元素的來源都不透明（jpg／mp4）', () => {
    for (const el of scene.elements.filter((e) => e.cover))
      for (const src of el.sprite.srcs ?? [el.sprite.src]) expect(src, el.id).toMatch(/\.(jpg|mp4)$/);
  });

  // 設計師回饋（FEEDBACK_1 超哥-4）：邊緣遮罩參考樓梯；樓梯本身已有、白底逃跑段不套。
  // 1217 Mob「都是滿版、無邊框」：手機不套；只有火燒工廠（不滿高）留上下淡出、左右不淡。
  // 1217 PC／Pad 效果框延伸到關門：走廊、門、暗燈關門疊在框底下，不再套
  it('除了樓梯、白底逃跑段與效果框底下的圖，每張圖都有邊緣遮罩（Mob 只有火燒工廠留上下）', () => {
    const masked = scene.elements.filter((e) => e.edgeMask).map((e) => e.id);
    expect(masked).toEqual(d === 'mob' ? ['fire'] : ['fire', 'feet', 'burn']);
    if (d === 'mob') {
      const m = scene.elements.find((e) => e.id === 'fire')!.edgeMask!;
      expect([m.left, m.right]).toEqual([0, 0]);
      expect(m.top).toBeGreaterThan(0);
      expect(m.bottom).toBeGreaterThan(0);
      // Mob 火燒圖上下各 96px 黑邊（956 高），淡出帶從內容的邊開始，不然黑邊交界的亮帶會變成兩條線
      expect(m.inset).toEqual({ top: 96 / 956, bottom: 96 / 956 });
    }
    for (const e of scene.elements) if (e.edgeMask) expect(e.cover).toBeUndefined();
  });

  // 設計師回饋（FEEDBACK_1 超哥-2）：圖片全部淡入淡出切換，規則見 architecture/no-trapped-escape-transitions.md
  it('「播一次」的段落逐格交叉淡化 24vh', () => {
    const vh = (p: number) => Math.round(p * (ESCAPE_TRACK_VH - 100));
    for (const e of scene.elements) {
      if (e.frameMode === 'scroll') expect(vh(e.crossfade ?? 0), e.id).toBe(24);
      else expect(e.crossfade, e.id).toBeUndefined();
    }
  });

  // 設計師回饋（1217）：火燒工廠、水簾洞的輪播改幻燈片淡入淡出、放慢；最後的工廠大火不改（6 fps 硬切）。
  // 腳不輪播（設計師回饋 1218），捲動播一次，由上面「播一次」的測試涵蓋
  it('火燒工廠、水簾洞輪播淡入淡出（停 0.6 秒＋淡 0.4 秒），工廠大火維持硬切', () => {
    const loops = scene.elements.filter((e) => e.frameMode === 'time');
    expect(loops.map((e) => e.id)).toEqual(['fire', 'stair', 'burn']);
    for (const id of ['fire', 'stair']) {
      const e = loops.find((x) => x.id === id)!;
      expect(e.timeCrossfade, id).toEqual({ holdMs: 600, fadeMs: 400 });
      expect(e.fps, id).toBeUndefined();
    }
    const burn = loops.find((x) => x.id === 'burn')!;
    expect(burn.timeCrossfade).toBeUndefined();
    expect(burn.fps).toBe(6);
  });

  // 設計師回饋：前面背景還沒淡出、走廊就疊上來 → 樓梯＋腳先淡到黑，走廊再淡入。
  // 1223 #30「走路的腳會變得有透明度，但應該要是實心（消失時比照逃跑的處理方式變暗）」：
  // 樓梯、腳各自降透明度時，樓梯會從腳裡透出來。改成兩張不動、上面疊黑幕 0 → 1（整組一起變暗），黑幕蓋滿才收掉
  const opacityKeys = (id: string) =>
    scene.elements.find((e) => e.id === id)!.keyframes.filter((k) => k.opacity !== undefined);
  /** 黑幕：滿版、不透明的黑圖，淡入區間 [開始, 蓋滿]、收掉的點 */
  const dimOf = (id: string) => {
    const el = scene.elements.find((e) => e.id === id)!;
    expect(el.cover, id).toBe('stage');
    expect(el.sprite.srcs, id).toEqual(['/img/no-trapped/escape/black.jpg']);
    const ks = opacityKeys(id);
    const full = ks.find((k) => k.opacity === 1)!.p;
    const start = ks.filter((k) => k.opacity === 0 && k.p < full).at(-1)!.p;
    const gone = ks.filter((k) => k.opacity === 0).at(-1)!.p;
    return { el, start, full, gone };
  };
  const layerOf = (id: string) => scene.elements.find((e) => e.id === id)!.keyframes[0]!.layer!;
  /** 這個元素在 [a, b) 之間不透明度一直是 1，到 b 才硬切成 0 */
  const solidUntil = (id: string, a: number, b: number) => {
    const ks = opacityKeys(id);
    const lastFull = ks.filter((k) => k.opacity === 1).at(-1)!.p;
    const gone = ks.filter((k) => k.opacity === 0).at(-1)!.p;
    expect(ks.filter((k) => k.p > a && k.p < b && k.opacity !== 1), id).toEqual([]);
    expect(lastFull, id).toBeGreaterThanOrEqual(b - 0.001);
    expect(gone, id).toBeCloseTo(b, 6);
  };

  it('樓梯＋腳整組變暗（黑幕淡入蓋滿才收掉，腳不會半透明），走廊才開始淡入（不交叉）', () => {
    const dim = dimOf('stairDim');
    // 黑幕在樓梯、腳之上（PC／Pad 在效果框之下，框不跟著暗）
    expect(layerOf('stairDim')).toBeGreaterThan(layerOf('stair'));
    expect(layerOf('stairDim')).toBeGreaterThan(layerOf('feet'));
    if (d !== 'mob') expect(layerOf('stairDim')).toBeLessThan(layerOf('frame'));
    // 是淡入，不是硬切（720～760）
    const vh = (p: number) => Math.round(p * (ESCAPE_TRACK_VH - 100));
    expect([vh(dim.start), vh(dim.full)]).toEqual([720, 760]);
    for (const id of ['stair', 'feet']) solidUntil(id, dim.start, dim.full);
    // 走廊等黑幕蓋滿才淡入；黑幕壓在走廊底下，等走廊完全不透明才收
    const walk = opacityKeys('walk');
    const walkFull = walk.find((k) => k.opacity === 1)!.p;
    const walkStart = walk.filter((k) => k.opacity === 0 && k.p < walkFull).at(-1)!.p;
    expect(walkStart).toBeGreaterThanOrEqual(dim.full);
    expect(layerOf('stairDim')).toBeLessThan(layerOf('walk'));
    expect(dim.gone).toBeGreaterThanOrEqual(walkFull);
  });

  // 1223 Figma 便條「滾動消失時會這樣」（暗燈關門淡到黑時，效果框的暗角變半透明、底下暗燈關門的方框透出來）：同上，整組變暗
  it('暗燈關門（＋效果框）整組變暗：黑幕淡入蓋滿才收掉，在畫面變白之前收', () => {
    const dim = dimOf('closedDim');
    expect(layerOf('closedDim')).toBeGreaterThan(layerOf('closed'));
    if (d !== 'mob') expect(layerOf('closedDim')).toBeGreaterThan(layerOf('frame'));
    expect(layerOf('closedDim')).toBeLessThan(layerOf('run'));
    const vh = (p: number) => Math.round(p * (ESCAPE_TRACK_VH - 100));
    expect([vh(dim.start), vh(dim.full)]).toEqual([1540, 1580]);
    for (const id of d === 'mob' ? ['closed'] : ['closed', 'frame']) solidUntil(id, dim.start, dim.full);
    // 背景從黑轉白（爆炸之後）前收掉，不然會蓋住白底
    const whiteStart = escapeScene(d).background.find((s) => s.color === '#000000' && s.p > 0)!.p;
    expect(dim.gone).toBeLessThanOrEqual(whiteStart);
  });

  // 設計師回饋：腳接走廊時走廊看起來變小——樓梯與腳原本放大過，改成跟其他插畫同寬（滿版的逃跑段不算）
  it('每張插畫同寬、不另外放大', () => {
    const framed = scene.elements.filter((e) => !e.cover);
    const widths = new Set(framed.map((e) => e.sprite.cellW * (e.keyframes[0]!.scale ?? 1)));
    expect([...widths]).toHaveLength(1);
    for (const e of scene.elements) for (const k of e.keyframes) expect(k.scale ?? 1, e.id).toBe(1);
  });

  // 設計師回饋：水簾洞樓梯上下緣也要像左右一樣揉邊（長圖被設計畫布裁出的硬邊）；Mob 滿版沒有這一刀，不套
  it.skipIf(d === 'mob')('樓梯上下緣淡入底色，其他圖不用', () => {
    const faded = scene.elements.filter((e) => e.designFade).map((e) => e.id);
    expect(faded).toEqual(['stair']);
    const stair = scene.elements.find((e) => e.id === 'stair')!;
    expect(stair.designFade!.top).toBeGreaterThan(0);
    expect(stair.designFade!.bottom).toBeGreaterThan(0);
  });

  // 設計師回饋（1222）：上下遮罩改成像 mp-illustration 的顆粒淡出（同 STAIR_EDGE 的顆粒）
  it.skipIf(d === 'mob')('樓梯上下緣是顆粒淡出，強度同 STAIR_EDGE', () => {
    const stair = scene.elements.find((e) => e.id === 'stair')!;
    expect(stair.designFade!.grain).toBe(STAIR_EDGE.grain);
    expect(stair.designFade!.grain).toBeGreaterThan(0);
  });

  // 設計師回饋：引言原地淡出後，第一張插畫原地淡入（舞台疊上來時是透明的，不會蓋住還在淡出的引言）
  it('火燒工廠從透明淡入', () => {
    const fire = scene.elements.find((e) => e.id === 'fire')!;
    expect(fire.keyframes[0]).toMatchObject({ p: 0, opacity: 0 });
    const oneAt = fire.keyframes.find((k) => k.opacity === 1)!.p;
    expect(Math.round(oneAt * (ESCAPE_TRACK_VH - 100))).toBe(60);
  });

  it('逃跑 6-1 淡入（不硬切）', () => {
    const run = scene.elements.find((e) => e.id === 'run')!;
    const zeroAt = run.keyframes.filter((k) => k.opacity === 0)[1]!.p;
    const oneAt = run.keyframes.find((k) => k.opacity === 1)!.p;
    expect(oneAt - zeroAt).toBeGreaterThan(0.001);
  });

  // 1209 交件：白色爆炸 3 張都滿版（Figma「All_story6-1～3」）；FEEDBACK_1 超哥-3 不用 zoom
  // 設計師回饋（1217）：6-1 多停一格（重複同一張，交叉淡化看不出來），讓 6-1 上的字幕有時間讀
  // 設計師回饋（1217）「逃跑的黑色也要改淡入淡出」：6-3 播完淡到黑（原本硬切），淡完才接工廠大火。
  // #135「最後轉場黑色，試試看網頁背景是黑色，圖片直接透明度 100 → 0%」：白底在 6-3 開始淡出那一刻切成黑，
  // 不跟著圖一起從白漸變到黑（漸變時暗的 6-3 疊在變灰的底上，會先變亮再變黑）
  it('逃跑 6-1（停兩格）→ 6-2 → 6-3 滿版、不放大，播完只有圖淡到黑（白底先切黑）', () => {
    const run = scene.elements.find((e) => e.id === 'run')!;
    expect(run.cover).toBe('stage');
    expect(run.sprite.srcs!.map((s) => s.match(/story6-(\d)/)![1])).toEqual(['1', '1', '2', '3']);
    for (const k of run.keyframes) if (k.scale !== undefined) expect(k.scale).toBe(1);
    const ks = run.keyframes.filter((k) => k.opacity !== undefined);
    const [lastFull, gone] = ks.slice(-2);
    expect([lastFull!.opacity, gone!.opacity]).toEqual([1, 0]);
    // 6-3 播完才開始淡（不吃掉 6-3 的停留），淡化 40vh
    expect(lastFull!.p).toBeCloseTo(run.range![1], 6);
    const vh = (p: number) => Math.round(p * (ESCAPE_TRACK_VH - 100));
    expect(vh(gone!.p - lastFull!.p)).toBe(40);
    // 背景：6-3 淡出前一刻還是白，淡出一開始就是黑（整段淡出都是黑底，沒有白 → 黑的漸變）
    const bg = scene.background!;
    expect(sampleColor(bg, lastFull!.p - 1e-4)).toBe('#ffffff');
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      expect(sampleColor(bg, lastFull!.p + t * (gone!.p - lastFull!.p)), `t ${t}`).toBe('#000000');
    }
    // 逃跑圖是不透明 JPG、cover 整個舞台：白底切黑的那一刻被圖蓋住看不到
    expect(run.sprite.srcs!.every((s) => s.endsWith('.jpg'))).toBe(true);
    expect(run.edgeMask).toBeUndefined();
    // 淡完才接工廠大火
    const burn = scene.elements.find((e) => e.id === 'burn')!;
    const burnStart = burn.keyframes.filter((k) => k.opacity === 0)[1]!.p;
    expect(gone!.p).toBeLessThanOrEqual(burnStart);
  });

  // 設計師回饋（FEEDBACK_1 超哥-5）：交件檔名的第 2、3 張順序反了
  // 設計師回饋（FEEDBACK_1 超哥-6）：最後的火 pin 住原地淡出到黑，再往下走
  it('工廠大火在捲動結束前淡到 0，字幕跟著淡出', () => {
    const burn = scene.elements.find((e) => e.id === 'burn')!;
    const ks = burn.keyframes.filter((k) => k.opacity !== undefined);
    const last = ks.at(-1)!;
    expect(last.opacity).toBe(0);
    expect(last.p).toBeLessThan(1);
    expect(last.p).toBeGreaterThan(0.9);
    // 淡出是漸變（不是硬切）
    const prev = ks.at(-2)!;
    expect(prev.opacity).toBe(1);
    expect(last.p - prev.p).toBeGreaterThan(0.01);
    // 字幕的退場區間＝火的淡出區間
    expect(ESCAPE_TEXT.burn.out).toEqual([prev.p, last.p]);
  });

  // 1209 交件：樓梯從腳的框上下露出來 → PC／Pad 疊效果框、框外塗黑；Mob 滿版不用。
  // 1217「只有 PAD PC 有邊框（從走路開始出現到關門）」：跟腳一起淡入，一路蓋過走廊、門，跟暗燈關門一起淡出
  it('效果框跟腳同尺寸，腳踩水淡入、暗燈關門淡出，疊在走廊與門之上（只有 PC／Pad）', () => {
    const frame = scene.elements.find((e) => e.id === 'frame');
    if (d === 'mob') {
      expect(frame).toBeUndefined();
      return;
    }
    const feet = scene.elements.find((e) => e.id === 'feet')!;
    expect(frame!.matte).toBe(true);
    expect([frame!.sprite.cellW, frame!.sprite.cellH]).toEqual([feet.sprite.cellW, feet.sprite.cellH]);
    const layer = (e: typeof feet) => e.keyframes[0]!.layer!;
    const byId = (id: string) => scene.elements.find((e) => e.id === id)!;
    for (const id of ['feet', 'walk', 'door', 'closed']) expect(layer(frame!), id).toBeGreaterThan(layer(byId(id)));
    expect(layer(frame!)).toBeLessThan(layer(byId('run')));
    const fades = (e: typeof feet) => e.keyframes.filter((k) => k.opacity !== undefined).map((k) => [k.p, k.opacity]);
    // 淡入同腳（前三個點：0、開始、完成），淡出同暗燈關門（最後兩個點）
    expect(fades(frame!).slice(0, 3)).toEqual(fades(feet).slice(0, 3));
    expect(fades(frame!).slice(-2)).toEqual(fades(byId('closed')).slice(-2));
    expect(fades(frame!)).toHaveLength(5);
  });

  // 1217 交件已照播放順序命名（舊交件 2、3 張順序反了，見 FEEDBACK_1 超哥-5）
  it('腳踩水依 3-1 → 3-2 → 3-3 播放', () => {
    const feet = scene.elements.find((e) => e.id === 'feet')!;
    expect(feet.sprite.srcs!.map((s) => s.match(/story3-(\d)/)![1])).toEqual(['1', '2', '3']);
  });

  // 1217 設計稿「不做 3 卡，一張過度」
  it('走廊是單張、不綁捲動播放', () => {
    const walk = scene.elements.find((e) => e.id === 'walk')!;
    expect(walk.sprite.srcs).toEqual([`/img/no-trapped/escape/story4-1_walk_${d}.jpg`]);
    expect(walk.frameMode).toBe('hold');
  });

  // 1217 設計稿：5-1 → 5-2 → 5-3 → 5-2 → 5-1（後兩卡沿用前面的圖），關門後淡入淡出接暗燈關門
  it('開關門原路關上（5-3 停兩格），再淡入暗燈關門 60vh', () => {
    const door = scene.elements.find((e) => e.id === 'door')!;
    expect(door.sprite.srcs!.map((s) => s.match(/story5-(\d)_opendoor/)![1])).toEqual(['1', '2', '3', '3', '2', '1']);
    const closed = scene.elements.find((e) => e.id === 'closed')!;
    expect(closed.sprite.srcs).toEqual([`/img/no-trapped/escape/story5-4_closedoor_${d}.jpg`]);
    expect(closed.keyframes[0]!.layer!).toBeGreaterThan(door.keyframes[0]!.layer!);
    const vh = (p: number) => Math.round(p * (ESCAPE_TRACK_VH - 100));
    const fadeStart = closed.keyframes.filter((k) => k.opacity === 0).at(1)!.p;
    const fadeEnd = closed.keyframes.find((k) => k.opacity === 1)!.p;
    expect(vh(fadeEnd) - vh(fadeStart)).toBe(60);
    // 開關門播完（回到 5-1）才開始淡入，暗燈關門蓋滿後開關門才消失
    expect(fadeStart).toBeGreaterThanOrEqual(door.range![1]);
    const doorGone = door.keyframes.filter((k) => k.opacity === 0).at(-1)!.p;
    expect(doorGone).toBeCloseTo(fadeEnd, 3);
    // 暗燈關門最後消失（1223 起由上面的黑幕淡到黑，本身蓋滿後才硬切，見「暗燈關門（＋效果框）整組變暗」）
    const last = closed.keyframes.filter((k) => k.opacity !== undefined).at(-1)!;
    expect(last.opacity).toBe(0);
  });

  it('字幕對到圖：鋼瓶標示在 5-3，關門從回到 5-1 到暗燈關門', () => {
    const door = scene.elements.find((e) => e.id === 'door')!;
    const [a, b] = door.range!;
    const slot = (b - a) / 6;
    // 5-3 是第 3、4 格
    expect(ESCAPE_TEXT.labels.in[1]).toBeGreaterThanOrEqual(a + slot * 2);
    expect(ESCAPE_TEXT.labels.out[0]).toBeLessThanOrEqual(a + slot * 4);
    expect(ESCAPE_TEXT.closeDoor.in[0]).toBeGreaterThanOrEqual(a + slot * 5);
    const closed = scene.elements.find((e) => e.id === 'closed')!;
    expect(ESCAPE_TEXT.closeDoor.out[1]).toBeLessThanOrEqual(closed.keyframes.filter((k) => k.opacity === 1).at(-1)!.p);
  });

  it.each(scene.elements)('$id 的每一格素材都存在、格數一致', (el) => {
    const srcs = el.sprite.srcs!;
    expect(srcs.length).toBe(el.sprite.frames);
    for (const src of srcs) expect(existsSync(resolve(__dirname, '../public', `.${src}`)), src).toBe(true);
  });

  it.each(scene.elements)('$id 的關鍵幀依 p 排序且在 0～1', (el) => {
    const ps = el.keyframes.map((k) => k.p);
    expect(ps).toEqual([...ps].sort((a, b) => a - b));
    ps.forEach((p) => expect(p).toBeGreaterThanOrEqual(0));
    ps.forEach((p) => expect(p).toBeLessThanOrEqual(1));
  });

  it('快取 key 不重複', () => {
    const keys = scene.elements.map((e) => e.sprite.src);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('escape 字幕', () => {
  it('每個 cue 都有中文字幕', () => {
    for (const c of ESCAPE_CUES) expect(zh.escape[c], c).toBeTruthy();
  });

  // 設計師回饋（1217）：逃跑字幕只放在 6-1，6-2、6-3 沒有字
  it('逃跑字幕在 6-1 → 6-2 交叉淡化開始前淡完，且停留至少 100vh', () => {
    const run = escapeScene('pc').elements.find((e) => e.id === 'run')!;
    const [a, b] = run.range!;
    const n = run.sprite.srcs!.length;
    const files = run.sprite.srcs!.map((s) => s.match(/story6-(\d)/)![1]);
    const toSecond = a + ((b - a) * files.indexOf('2')) / n;
    expect(ESCAPE_TEXT.run.out[1]).toBeLessThanOrEqual(toSecond - run.crossfade! / 2 + 1e-9);
    const hold = (ESCAPE_TEXT.run.out[0] - ESCAPE_TEXT.run.in[1]) * (ESCAPE_TRACK_VH - 100);
    expect(hold).toBeGreaterThanOrEqual(100 - 1e-6);
  });

  it('字幕依序出現、不重疊', () => {
    for (let i = 1; i < ESCAPE_CUES.length; i++) {
      const prev = ESCAPE_TEXT[ESCAPE_CUES[i - 1]!];
      const cur = ESCAPE_TEXT[ESCAPE_CUES[i]!];
      expect(cur.in[0]).toBeGreaterThanOrEqual(prev.out[1]);
    }
  });
});

// 設計師回饋 1222 #136「超哥文字位置」：Figma「建議調整後」中英文各一套 PC 位置，Pad 有稿的段落照稿，其他交給 CSS
describe('escape 字幕位置', () => {
  const langs: EscapeLang[] = ['zh', 'en'];

  it('PC 中英文每個 cue 都有位置，且在設計畫布 1280×720 裡', () => {
    for (const lang of langs) {
      for (const c of ESCAPE_CUES) {
        const [x, y, w] = ESCAPE_CAPTION_PC[lang][c];
        expect(x, `${lang} ${c}`).toBeGreaterThanOrEqual(0);
        expect(y, `${lang} ${c}`).toBeGreaterThanOrEqual(0);
        expect(x + w, `${lang} ${c}`).toBeLessThanOrEqual(1280);
        expect(y, `${lang} ${c}`).toBeLessThan(720);
      }
    }
  });

  it('PC 樓梯到關門的字幕靠左對齊同一條線（「位置錯誤 要左移」）；中文一行 15 字', () => {
    const story: EscapeCue[] = ['stair', 'acid', 'corridor', 'labels', 'closeDoor'];
    const left = { zh: ESCAPE_CAPTION_PC.zh.stair[0], en: ESCAPE_CAPTION_PC.en.stair[0] };
    for (const lang of langs) {
      for (const c of story) expect(ESCAPE_CAPTION_PC[lang][c][0], `${lang} ${c}`).toBe(left[lang]);
      expect(left[lang]).toBeLessThan(200);
    }
    // 18px、字距 10% → 一字 19.8px，15 字放得下、16 字放不下
    for (const c of story) {
      const w = ESCAPE_CAPTION_PC.zh[c][2];
      expect(w, c).toBeGreaterThanOrEqual(15 * 19.8 - 1.8);
      expect(w, c).toBeLessThan(16 * 19.8 - 1.8);
    }
  });

  it('PC 走廊、鋼瓶標示、關門的字幕在畫面上半（「位置錯誤 要上移」）', () => {
    for (const lang of langs) {
      for (const c of ['corridor', 'labels', 'closeDoor'] as EscapeCue[]) {
        expect(ESCAPE_CAPTION_PC[lang][c][1], `${lang} ${c}`).toBeLessThan(200);
      }
    }
  });

  it('PC 工廠大火字幕往上移（「目前壓圖太多 要上移」）', () => {
    for (const lang of langs) expect(ESCAPE_CAPTION_PC[lang].burn[1], lang).toBeLessThanOrEqual(120);
  });

  it('爆炸（黑畫面）字幕水平置中：PC 中英文、Pad', () => {
    for (const lang of langs) {
      const [x, , w] = ESCAPE_CAPTION_PC[lang].explosion;
      expect(Math.abs(x + w / 2 - 640), lang).toBeLessThanOrEqual(10);
    }
    const [x, , w] = ESCAPE_CAPTION_PAD.explosion!;
    expect(Math.abs(x + w / 2 - 384)).toBeLessThanOrEqual(2);
  });

  it('Pad 只有有稿的段落給位置（設計畫布 768×1024），其他交給 CSS 預設', () => {
    // 火燒工廠改成依插畫往上推算（水平照稿，見下方錨定）
    expect(Object.keys(ESCAPE_CAPTION_PAD).sort()).toEqual(['acid', 'explosion', 'run', 'stair']);
    for (const [c, [x, y, w]] of Object.entries(ESCAPE_CAPTION_PAD)) {
      expect(x, c).toBeGreaterThanOrEqual(0);
      expect(x + w, c).toBeLessThanOrEqual(768);
      expect(y, c).toBeLessThan(1024);
    }
  });

  it('escapeCaptionBox 換成設計畫布的百分比；Mob、Pad 沒稿的段落回 undefined', () => {
    const [x, y, w] = ESCAPE_CAPTION_PC.en.corridor;
    expect(escapeCaptionBox('pc', 'en', 'corridor')).toEqual({
      left: `${(x / 1280) * 100}%`,
      top: `${(y / 720) * 100}%`,
      width: `${(w / 1280) * 100}%`,
    });
    const [px, py, pw] = ESCAPE_CAPTION_PAD.stair!;
    expect(escapeCaptionBox('pad', 'zh', 'stair')).toEqual({
      left: `${(px / 768) * 100}%`,
      top: `${(py / 1024) * 100}%`,
      width: `${(pw / 768) * 100}%`,
    });
    expect(escapeCaptionBox('mob', 'zh', 'fire')).toBeUndefined();
    expect(escapeCaptionBox('mob', 'en', 'stair')).toBeUndefined();
  });

  // 設計師回饋 1224「PC版 逃跑文字位置上移」：Figma「消防員殉職-群組編輯1218版」node 5311-453 的
  // PC／PC_4-1（1280×720）文字框頂都是 y 88；兩張 PAD_story6-1（768×1024）都是 y 101；中文框寬 580.5、置中
  it('逃跑字幕水平置中（PC 中英文、Pad），框頂照 1224 稿，框寬放得下最長一行', () => {
    expect(ESCAPE_CAPTION_PC.zh.run[1]).toBe(88);
    expect(ESCAPE_CAPTION_PC.en.run[1]).toBe(88);
    for (const lang of langs) {
      const [x, , w] = ESCAPE_CAPTION_PC[lang].run;
      expect(Math.abs(x + w / 2 - 640), lang).toBeLessThanOrEqual(1);
      // 中文 26px、字距 0.05em：「然後連滾帶爬逃出來...」約 300px；照稿框寬 580
      expect(w, lang).toBeGreaterThanOrEqual(420);
    }
    const [x, y, w] = ESCAPE_CAPTION_PAD.run!;
    expect(y).toBe(101);
    expect(Math.abs(x + w / 2 - 384)).toBeLessThanOrEqual(1);
    expect(w).toBeGreaterThanOrEqual(420);
    expect(x + w).toBeLessThanOrEqual(768);
  });

  // 逃跑的圖 cover 舞台，overlay 是 contain、最大 1 倍的設計畫布：PC 框頂改成圖上的 y 跟著圖縮放（ESCAPE_PC_COVER_CUES），
  // 舞台比 1280×720 大時字不會掉到圖的下面（設計師 1800×1007 截圖裡第一行中心在畫面 24%，稿是 15%）
  describe('PC 逃跑框頂跟著滿版的圖縮放', () => {
    /** 把 escapePcCoverTop 的 CSS 在指定舞台（overlay 為 contain、最大 1 倍的設計畫布，垂直置中）算成舞台座標 px */
    const stageTop = (css: string, sw: number, sh: number) => {
      const c = Math.min(sw / 1280, sh / 720, 1);
      const cqh = (720 * c) / 100;
      const lvh = sh / 100;
      const vw = sw / 100;
      const m = css.match(/^calc\(50cqh \+ max\((\d+)px - 50lvh, \((-?\d+) - 360\) \* max\(100vw \/ 1280, 100lvh \/ 720\)\)\)$/)!;
      expect(m, css).toBeTruthy();
      const minTop = Number(m[1]);
      const y = Number(m[2]);
      const overlayTop = (sh - 720 * c) / 2;
      return overlayTop + 50 * cqh + Math.max(minTop - 50 * lvh, (y - 360) * Math.max((100 * vw) / 1280, (100 * lvh) / 720));
    };

    it('只有逃跑；其他段落仍是設計畫布的百分比', () => {
      expect(ESCAPE_PC_COVER_CUES).toEqual(['run']);
      for (const lang of langs) {
        expect(escapeCaptionBox('pc', lang, 'run')!.top).toBe(escapePcCoverTop(88));
        expect(escapeCaptionBox('pc', lang, 'fire')!.top).toMatch(/%$/);
      }
      // Pad 的圖和設計畫布同比例（768×1024），照畫布百分比
      expect(escapeCaptionBox('pad', 'zh', 'run')!.top).toBe(`${(101 / 1024) * 100}%`);
    });

    it('舞台 1280×720 時就是稿的 y 88；1800×1007 時對齊圖上的 y 88（原本照畫布會落在 217）', () => {
      const css = escapePcCoverTop(88);
      expect(stageTop(css, 1280, 720)).toBeCloseTo(88, 6);
      const s = Math.max(1800 / 1280, 1007 / 720);
      expect(stageTop(css, 1800, 1007)).toBeCloseTo(1007 / 2 + (88 - 360) * s, 6);
      expect(stageTop(css, 1800, 1007)).toBeLessThan(130);
    });

    it('矮的舞台不鑽進 header（框頂至少 ESCAPE_PC_COVER_MIN_TOP）', () => {
      expect(ESCAPE_PC_COVER_MIN_TOP).toBeGreaterThanOrEqual(60);
      expect(stageTop(escapePcCoverTop(88), 1280, 600)).toBeCloseTo(ESCAPE_PC_COVER_MIN_TOP, 6);
    });
  });

  // 設計師回饋 1222「文字的位置不是算 absolute top，而是根據中間插畫往上推算」（使用者決定：只改 Pad）：
  // Pad 沒稿的段落，字幕底部貼在插畫格（620×478）頂端往上 ESCAPE_PAD_GAP；
  // 間距照 Figma Pad「火燒工廠」：字框底 ≈ 333、插畫格 Y 373 → 40
  describe('Pad 沒稿的段落：字幕依插畫往上推算', () => {
    const pad = escapeScene('pad');
    const H = pad.design.h;
    /** 插畫格頂（設計 px），跟 paper-scroll cellRect 同算法 */
    const cellTop = (id: string) => {
      const el = pad.elements.find((e) => e.id === id)!;
      const k = el.keyframes[0]!;
      return k.y! * H - (el.sprite.anchor?.[1] ?? 1) * el.sprite.cellH * (k.scale ?? 1);
    };
    // [段落, 插畫, 字框 [左, 寬]]：沒稿的段落同插畫格（照 Pad 水簾洞稿 x 74、寬 620，使用者 1222 決定）；
    // 火燒工廠水平維持稿的 x 164、寬 440；工廠大火維持 Figma 中文稿的 x 185、寬 390（一行 19 字斷在「玻璃」後）
    const anchored: [EscapeCue, string, [number, number]][] = [
      ['fire', 'fire', [164, 440]],
      ['corridor', 'walk', [74, 620]],
      ['labels', 'door', [74, 620]],
      ['closeDoor', 'closed', [74, 620]],
      ['burn', 'burn', [185, 390]],
    ];

    it('間距 40 設計 px（Figma Pad 火燒工廠）', () => {
      expect(ESCAPE_PAD_GAP).toBe(40);
    });

    it.each(anchored)('%s：字幕底 ＋ 間距 ＝ %s 插畫格頂，最高到 top 6%', (c, id, [left, width]) => {
      for (const lang of langs) {
        const box = escapeCaptionBox('pad', lang, c)!;
        expect(box, `${lang} ${c}`).toBeDefined();
        const bottomPx = (1 - parseFloat(box.bottom!) / 100) * H;
        expect(bottomPx + ESCAPE_PAD_GAP).toBeCloseTo(cellTop(id), 6);
        expect(bottomPx).toBeCloseTo(PAD_ILLUSTRATION_TOP - ESCAPE_PAD_GAP, 6);
        // 最小 top：同 CSS 預設 6%，字太多時從這裡往下排、不會跑出畫面頂或鑽進 header
        expect(box.top).toBe(`${ESCAPE_CAPTION_MIN_TOP * 100}%`);
        expect(ESCAPE_CAPTION_MIN_TOP).toBe(0.06);
        expect(parseFloat(box.left!)).toBeCloseTo((left / 768) * 100, 6);
        expect(parseFloat(box.width!)).toBeCloseTo((width / 768) * 100, 6);
        expect(escapeCaptionAnchored('pad', c), c).toBe(true);
      }
    });

    // 使用者 1223 決定：Pad 插畫統一格頂 373（Figma 英文 4 行稿「字幕 → 40 → 620×478 插畫」整塊垂直置中的位置），
    // 所有插畫格、效果框、工廠大火都一樣
    it('Pad 每個插畫格都是 620×478、格頂 PAD_ILLUSTRATION_TOP（373）', () => {
      expect(PAD_ILLUSTRATION_TOP).toBe(373);
      for (const id of ['fire', 'feet', 'frame', 'walk', 'door', 'closed', 'burn']) {
        const el = pad.elements.find((e) => e.id === id)!;
        expect([el.sprite.cellW, el.sprite.cellH], id).toEqual([620, 478]);
        expect(cellTop(id), id).toBeCloseTo(PAD_ILLUSTRATION_TOP, 6);
      }
    });

    it('工廠大火中文一行 19 字（18px、字距 0.1em → 一字 19.8px，換行和稿一樣）', () => {
      expect(390).toBeGreaterThanOrEqual(19 * 19.8);
      expect(390).toBeLessThan(20 * 19.8);
    });

    it('有稿的段落、爆炸、逃跑、PC 都不錨定（Mob 見下方）', () => {
      for (const c of ['stair', 'acid', 'explosion', 'run'] as EscapeCue[]) {
        expect(escapeCaptionAnchored('pad', c), c).toBe(false);
        expect(escapeCaptionBox('pad', 'en', c)?.bottom, c).toBeUndefined();
      }
      for (const c of ESCAPE_CUES) {
        expect(escapeCaptionAnchored('pc', c), c).toBe(false);
        expect(escapeCaptionBox('pc', 'en', c)?.bottom, c).toBeUndefined();
      }
    });
  });

  // 設計師回饋 1223 #136 Mob「走路（要靠下）、探勘（要靠下）、逃跑（某些尺寸載具會壓圖）、火燒小屋（要靠近小屋上方）」：
  // Mob 滿版 cover，CSS 的 % 是看得到的那塊，跟插畫不同步；改用設計畫布 y 換算，字跟著插畫走
  describe('Mob 字幕依插畫定位', () => {
    const mob = escapeScene('mob');
    const { design } = mob;
    /** 設計畫布 y → overlay y（舞台 CSS px），用 paper-scroll 的 fitTransform 算，跟 CSS 的算式對照 */
    const viaFit = (y: number, w: number, h: number) => {
      const t = fitTransform(design, { w, h }, mob.fit, mob.anchor, mob.maxCrop, mob.maxScale);
      return t.offsetY + y * t.scale - Math.max(0, t.offsetY);
    };
    const overlayOf = (w: number, h: number) => {
      const t = fitTransform(design, { w, h }, mob.fit, mob.anchor, mob.maxCrop, mob.maxScale);
      return {
        w: Math.min(w, t.offsetX + design.w * t.scale) - Math.max(0, t.offsetX),
        h: Math.min(h, t.offsetY + design.h * t.scale) - Math.max(0, t.offsetY),
      };
    };
    // 常見手機（直拿）＋ Mob 設計畫布；摺疊機外螢幕（344×882）是 smart 退回 contain 的情況
    const phones: [number, number][] = [
      [414, 736],
      [375, 667],
      [360, 640],
      [390, 844],
      [414, 896],
      [430, 932],
      [390, 664],
      [344, 882],
    ];

    it('escapeMobOverlayY（CSS 算式的 JS 版）跟 fitTransform 一致：cover 與 contain 都對', () => {
      for (const [w, h] of phones) {
        const o = overlayOf(w, h);
        for (const y of [0, 130, 368, 433, 544, 736]) {
          expect(escapeMobOverlayY(y, o.w, o.h), `${w}×${h} y ${y}`).toBeCloseTo(viaFit(y, w, h), 6);
        }
      }
    });

    it('CSS：top／bottom 用 cqw／cqh 寫成同一條算式', () => {
      expect(escapeMobDesignTop(433)).toBe('calc(50cqh + (433 - 368) * max(100cqw / 414, 100cqh / 736))');
      expect(escapeMobDesignBottom(130)).toBe('calc(50cqh - (130 - 368) * max(100cqw / 414, 100cqh / 736))');
    });

    it('走路、探勘：字頂在人物（腳底）下方 ESCAPE_MOB_GAP，往下排', () => {
      // 素材量的：story3-2 鞋底最低在第 818 列（2x）→ 409；story4-1 消防員腳底約第 1040 列 → 520
      expect(ESCAPE_MOB_GAP).toBe(24);
      for (const lang of langs) {
        expect(escapeCaptionBox('mob', lang, 'acid')).toEqual({ top: escapeMobDesignTop(409 + ESCAPE_MOB_GAP) });
        expect(escapeCaptionBox('mob', lang, 'corridor')).toEqual({ top: escapeMobDesignTop(520 + ESCAPE_MOB_GAP) });
        expect(escapeCaptionAnchored('mob', 'acid')).toBe(false);
        expect(escapeCaptionAnchored('mob', 'corridor')).toBe(false);
      }
    });

    it('火燒小屋：字底在火焰頂上方 ESCAPE_MOB_GAP，字多往上長（--anchored），最高到 top 6%', () => {
      const burn = mob.elements.find((e) => e.id === 'burn')!;
      const k = burn.keyframes[0]!;
      const cellTop = k.y! * design.h - 0.5 * burn.sprite.cellH;
      // story7-3 火焰最高在第 152 列（2x）→ 格內 76
      const flameTop = cellTop + 76;
      for (const lang of langs) {
        expect(escapeCaptionBox('mob', lang, 'burn')).toEqual({
          top: `${ESCAPE_CAPTION_MIN_TOP * 100}%`,
          bottom: escapeMobDesignBottom(flameTop - ESCAPE_MOB_GAP),
        });
      }
      expect(escapeCaptionAnchored('mob', 'burn')).toBe(true);
    });

    // 設計師的截圖是 LINE 內建瀏覽器（約 390×652）：原本字頂 7%＋兩行 80px，畫面越矮字越往圖裡鑽（字底約在設計 y 155，橘色煙霧裡）
    it('逃跑：字底固定在設計畫布 y 130（Figma MOB 6-1：框頂 50＋兩行 24/40），跟著滿版的圖縮放，不壓到橘色煙霧', () => {
      for (const lang of langs) {
        expect(escapeCaptionBox('mob', lang, 'run')).toEqual({
          top: `${ESCAPE_MOB_RUN_MIN_TOP * 100}%`,
          bottom: escapeMobDesignBottom(130),
        });
      }
      expect(ESCAPE_MOB_RUN_MIN_TOP).toBe(0.02);
      expect(escapeCaptionAnchored('mob', 'run')).toBe(true);
      // 414×736 時跟稿一樣：字頂 130 − 80 ＝ 50
      expect(escapeMobOverlayY(130, 414, 736) - 80).toBeCloseTo(50, 6);
      // 直拿手機（cover）兩行字放得下、不會被最小 top 往下推：字底就是 130
      for (const [w, h] of [...phones, [390, 652] as [number, number]].filter(
        ([w, h]) => w / h <= 0.5625 / 0.75 && w / h >= 0.5625 * 0.75,
      )) {
        const o = overlayOf(w, h);
        const top = escapeMobOverlayY(130, o.w, o.h) - 80;
        expect(top, `${w}×${h}`).toBeGreaterThanOrEqual(ESCAPE_MOB_RUN_MIN_TOP * o.h);
      }
    });

    it('其他段落 Mob 用 CSS 預設（爆炸垂直置中），不錨定', () => {
      for (const c of ['fire', 'stair', 'labels', 'closeDoor', 'explosion'] as EscapeCue[]) {
        for (const lang of langs) expect(escapeCaptionBox('mob', lang, c), `${lang} ${c}`).toBeUndefined();
        expect(escapeCaptionAnchored('mob', c), c).toBe(false);
      }
    });
  });

  // 使用者決定（1222）：英文走廊、關門只有 PC 照稿一句一行手動斷行，Pad／Mob 與中文維持自動換行
  it('PC 英文走廊、關門照稿手動斷行；其他載具、中文、其他段落不斷行', () => {
    expect(escapeCaptionText('pc', 'en', 'corridor', en.escape.corridor).split('\n')).toEqual([
      'As we moved through the building,',
      'we checked for hazards along the way.',
      'I opened the door to one room…',
    ]);
    expect(escapeCaptionText('pc', 'en', 'closeDoor', en.escape.closeDoor).split('\n')).toEqual([
      'I closed the door and told the colleague',
      'beside me, ‘We shouldn’t stay here.',
      'Let’s keep moving.’',
    ]);
    for (const d of ['pad', 'mob'] as EscapeDevice[]) {
      for (const c of ['corridor', 'closeDoor'] as const) {
        expect(escapeCaptionText(d, 'en', c, en.escape[c]), `${d} ${c}`).toBe(en.escape[c]);
      }
    }
    for (const c of ESCAPE_CUES) {
      expect(escapeCaptionText('pc', 'zh', c, zh.escape[c]), `zh ${c}`).toBe(zh.escape[c]);
      if (c !== 'corridor' && c !== 'closeDoor') {
        expect(escapeCaptionText('pc', 'en', c, en.escape[c]), `en ${c}`).toBe(en.escape[c]);
      }
    }
  });

  it('Mob 爆炸字幕垂直置中', () => {
    expect(ESCAPE_MIDDLE_CUES).toEqual(['explosion']);
  });
});

describe('escape 載具與縮放', () => {
  it('依斷點選場景', () => {
    expect(escapeDeviceOf(390)).toBe('mob');
    expect(escapeDeviceOf(768)).toBe('pad');
    expect(escapeDeviceOf(1280)).toBe('pc');
  });

  // 設計師回饋（1217）Mob「都是滿版、無邊框」：直拿手機設計畫布蓋滿舞台、上下不留黑邊；樓梯不疊上下緣漸層
  it('Mob 滿版：直拿手機 cover 舞台，橫拿裁太多才退回 contain', () => {
    const { design, fit, anchor, maxCrop, maxScale, elements } = escapeScene('mob');
    for (const stage of [{ w: 390, h: 844 }, { w: 375, h: 667 }, { w: 430, h: 932 }, { w: 360, h: 780 }]) {
      const t = fitTransform(design, stage, fit, anchor, maxCrop, maxScale);
      expect(design.w * t.scale, `${stage.w}×${stage.h}`).toBeGreaterThanOrEqual(stage.w - 0.5);
      expect(design.h * t.scale, `${stage.w}×${stage.h}`).toBeGreaterThanOrEqual(stage.h - 0.5);
    }
    const land = fitTransform(design, { w: 740, h: 360 }, fit, anchor, maxCrop, maxScale);
    expect(design.h * land.scale).toBeLessThanOrEqual(360 + 0.5);
    expect(elements.find((e) => e.id === 'stair')!.designFade).toBeUndefined();
    // PC／Pad 不變
    expect(escapeScene('pc').fit).toBe('contain');
    expect(escapeScene('pad').fit).toBe('contain');
  });

  // 設計師回饋（1217）Pad 滴水長圖「高度要和其他步驟一樣」；使用者 1223 決定露出段 = 插畫格（Figma Pad 水簾洞也是 620×478），
  // 維持直邊（不套圓角框），在露出段裡往下看到底
  it('Pad 樓梯露出段 = 插畫格 [373, 851]，在露出段裡往下看到底；上下淡出帶維持露出段的 15%', () => {
    const pc = escapeScene('pc');
    const pad = escapeScene('pad');
    const pcStair = pc.elements.find((e) => e.id === 'stair')!;
    const stair = pad.elements.find((e) => e.id === 'stair')!;
    const feet = pad.elements.find((e) => e.id === 'feet')!;
    const H = pad.design.h;
    // PC 露出整張畫布（不設 window）
    expect(pcStair.designFade!.window).toBeUndefined();
    const [w0, w1] = stair.designFade!.window!;
    expect(w0 * H).toBeCloseTo(PAD_ILLUSTRATION_TOP, 6);
    expect(w1 * H).toBeCloseTo(PAD_ILLUSTRATION_TOP + feet.sprite.cellH, 6);
    expect(w1 * H).toBeCloseTo(851, 6);
    expect([stair.designFade!.top, stair.designFade!.bottom]).toEqual([0.15, 0.15]);
    // 不套 edgeMask（素材左右畫好暗角）
    expect(stair.edgeMask).toBeUndefined();
    const ys = stair.keyframes.filter((k) => k.y !== undefined).map((k) => k.y!);
    expect(ys[0]).toBeCloseTo(w0, 6);
    expect(ys.at(-1)! + stair.sprite.cellH / H).toBeCloseTo(w1, 6);
  });

  // 設計師回饋（1222）Pad 腳踩水：「調整位置不要露出梯子，水可以多一點」；
  // 1223 #30「滴水長圖依然會露出背景」＋ #134 紅字「水簾洞 PC/PAD 定位不要看到背景樓梯和水反光」：
  // 往下看到底（腳踩水）時，效果框裡只留平的水面——樓梯、水面上的反光帶都要在框上緣以上（框外塗黑）
  it.each([
    // 素材（2x）：PC 1620×3200 → 格內 810×1600，水面第 1510 列、反光帶到約第 1700 列、底部暗角從約第 2882 列開始；
    // Pad 1240×2600 → 620×1300，水面第 1213 列、反光帶到約第 1370 列、暗角從約第 2427 列開始
    { dev: 'pc' as EscapeDevice, assetH: 3200, cellMax: 1600, reflectionEnd: 1700, vignette: 2882 },
    { dev: 'pad' as EscapeDevice, assetH: 2600, cellMax: 1300, reflectionEnd: 1370, vignette: 2427 },
  ])('$dev 腳踩水時效果框裡只看到水：樓梯與水面反光都在框上緣以上，框下緣還沒到素材底部的暗角', (c) => {
    const s = escapeScene(c.dev);
    const stair = s.elements.find((e) => e.id === 'stair')!;
    const frame = s.elements.find((e) => e.id === 'frame')!;
    const H = s.design.h;
    const toCell = (row: number) => (row / c.assetH) * c.cellMax;
    const endY = stair.keyframes.filter((k) => k.y !== undefined).at(-1)!.y! * H;
    const frameTop = frame.keyframes[0]!.y! * H - frame.sprite.cellH / 2;
    const frameBottom = frameTop + frame.sprite.cellH;
    if (c.dev === 'pad') expect(frameTop).toBeCloseTo(PAD_ILLUSTRATION_TOP, 6);
    // 反光帶的底在框上緣以上（留 10px）
    expect(endY + toCell(c.reflectionEnd)).toBeLessThanOrEqual(frameTop - 10 + 0.5);
    // 往下看到底的那一刻長圖要接著框：長圖不能超出素材，框下緣對到的素材列在底部暗角之前
    expect(stair.sprite.cellH).toBeLessThanOrEqual(c.cellMax);
    expect(frameBottom - endY).toBeLessThan(toCell(c.vignette));
    // 往下看到底時長圖底對齊露出段底（PC 是設計畫布底）
    const winBottom = (stair.designFade!.window?.[1] ?? 1) * H;
    expect(endY + stair.sprite.cellH).toBeCloseTo(winBottom, 6);
  });

  // 使用者 1223 決定 Pad 插畫統一格頂 373；PC／Mob 不動（火燒工廠、工廠大火 y 0.56，其他置中，樓梯露出整張畫布）
  it('PC／Mob 插畫位置不變', () => {
    for (const d of ['pc', 'mob'] as EscapeDevice[]) {
      const s = escapeScene(d);
      const y = (id: string) => s.elements.find((e) => e.id === id)?.keyframes[0]!.y;
      expect(y('fire'), d).toBe(0.56);
      expect(y('burn'), d).toBe(0.56);
      for (const id of ['feet', 'walk', 'door', 'closed', 'run']) expect(y(id), `${d} ${id}`).toBe(0.5);
      if (d === 'pc') expect(y('frame')).toBe(0.5);
      const stair = s.elements.find((e) => e.id === 'stair')!;
      expect(stair.designFade?.window, d).toBeUndefined();
      expect(stair.keyframes[0]!.y, d).toBe(0);
    }
  });

  it('PC 大螢幕不放大插畫（maxScale 1），兩側露出背景', () => {
    const { design, fit, anchor, maxCrop, maxScale } = escapeScene('pc');
    const t = fitTransform(design, { w: 1920, h: 1080 }, fit, anchor, maxCrop, maxScale);
    expect(t.scale).toBe(1);
    expect(t.offsetX).toBe((1920 - 1280) / 2);
  });
});

// 逃跑字幕字級：1223 #35「逃跑字體加粗放大」→ 1224「字級調整」中英各一套（PC/PAD）；Mob 維持 24/40。Pad 跟著設計畫布縮放（cqw）
describe('escape 逃跑字幕字級', () => {
  const scss = readFileSync(
    resolve(__dirname, '../app/components/02.no-trapped/NoTrappedEscape.scss'),
    'utf8',
  ).replace(/\r\n/g, '\n');
  /** 從 `selector {` 開始、大括號配對的區塊內容 */
  const block = (src: string, selector: string): string => {
    const start = src.indexOf(`${selector} {`);
    if (start < 0) throw new Error(`${selector} not found`);
    const open = src.indexOf('{', start);
    let depth = 0;
    for (let i = open; i < src.length; i++) {
      if (src[i] === '{') depth++;
      else if (src[i] === '}' && --depth === 0) return src.slice(open + 1, i);
    }
    throw new Error(`${selector} not closed`);
  };
  /** 區塊本身（不含巢狀區塊）的宣告 */
  const own = (body: string) => body.replace(/[^{};]*\{[^{}]*\}/g, '');

  // 設計師回饋 1224「字級調整」（Figma「消防員殉職-群組編輯1218版」node 5311-453 的標註）：
  // 中文 Noto Sans TC semi bold、PC/PAD 26/44、字距 5%；英文 Noto Sans bold、PC/PAD 24/36、字距 0%（取代 1223 中英同一套的 32/54）
  it('PC（預設）中文 26/44 semi bold、字距 5%；英文 24/36 bold、字距 0', () => {
    const run = block(scss, '&__caption--center');
    expect(own(run)).toMatch(/font-weight:\s*600;/);
    expect(own(run)).toMatch(/font-size:\s*26px;/);
    expect(own(run)).toMatch(/line-height:\s*44px;/);
    expect(own(run)).toMatch(/letter-spacing:\s*0\.05em;/);
    const en = block(run, '&:lang(en)');
    expect(en).toMatch(/font-weight:\s*700;/);
    expect(en).toMatch(/font-size:\s*24px;/);
    expect(en).toMatch(/line-height:\s*36px;/);
    expect(en).toMatch(/letter-spacing:\s*0;/);
  });

  it('Pad 跟著設計畫布縮放：中文 26/44、英文 24/36（768 寬的設計 px）', () => {
    const pad = block(scss, '&--pad &__caption--center');
    expect(own(pad)).toMatch(/font-size:\s*calc\(26 \/ 768 \* 100cqw\);/);
    expect(own(pad)).toMatch(/line-height:\s*calc\(44 \/ 26 \* 1em\);/);
    const en = block(pad, '&:lang(en)');
    expect(en).toMatch(/font-size:\s*calc\(24 \/ 768 \* 100cqw\);/);
    expect(en).toMatch(/line-height:\s*calc\(36 \/ 24 \* 1em\);/);
  });

  it('Mob 中英文維持 24/40、semi bold、字距 5%，蓋過英文依畫面高度縮行高與 PC/PAD 的英文設定（寫在後面、權重較高）', () => {
    const sel = '&--mob &__caption--center,\n  &--mob &__caption--center:lang(en)';
    const mob = block(scss, sel);
    expect(mob).toMatch(/font-weight:\s*600;/);
    expect(mob).toMatch(/font-size:\s*24px;/);
    expect(mob).toMatch(/line-height:\s*40px;/);
    expect(mob).toMatch(/letter-spacing:\s*0\.05em;/);
    expect(scss.indexOf(sel)).toBeGreaterThan(scss.indexOf('&--mob &__caption:lang(en)'));
  });
});
