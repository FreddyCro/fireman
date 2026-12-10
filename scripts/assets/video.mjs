#!/usr/bin/env node
/**
 * 影片衍生版：public/img 的影片 → 置中裁切的 mob 版。重壓後逐格驗證和原檔看得到的部分一致，通過才寫入。
 * 設計見 architecture/2026-12-08-image-optimization-design.md「影片 mob 裁切版」。
 *
 *   node scripts/assets/video.mjs           # 原檔換過或衍生檔不在才重轉，並驗證
 *   node scripts/assets/video.mjs --force   # 全部重轉
 *   node scripts/assets/video.mjs --check   # 不重轉，只驗證現有檔案
 *
 * 需要 ffmpeg（含 libvmaf，例如 BtbN 的 win64-gpl build）與同目錄的 ffprobe：
 * 環境變數 FFMPEG 指到 ffmpeg 執行檔，沒設就找 PATH 上的 ffmpeg。
 *
 * 驗證（任何一項不過就不寫入、exit 1；報告與比對圖在 temp/video-verify/）：
 *   1. 結構和原檔相同：編碼、profile、色彩標記、格數、每格時間戳、全部 keyframe（scrub 用）、沒有音軌
 *   2. 逐格畫質：和原檔裁同一塊比，每一格都要過 LIMITS。scrub 停下來時每格都是靜止畫面，
 *      VMAF 把每格重複一次（fps × 2），讓動態遮蔽不起作用，算的是靜止畫面的分數
 *   3. 對照組：原檔裁切位置偏 OFFSET_CONTROL px 再比，SSIM 要明顯掉，證明第 2 項真的分得出裁錯位置
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const OUT_ROOT = 'public/img';
/** 每個衍生檔上次驗證通過時的指紋與分數（sha1 前 16 碼），test/hero-mob-crop.spec.ts 用它確認衍生檔沒過期 */
const MANIFEST = 'assets-src/video-manifest.json';
const REPORT_DIR = 'temp/video-verify';

/**
 * 衍生版本：輸出 key → 來源 key、裁切大小（置中）、CRF。
 * hero 3-6v：mob 直式舞台（寬/高 ≤ 3:4）只看得到中間 810 寬。裁 832（16 的倍數，置中位移 544 也是），
 * 壓縮區塊和原檔對齊、重壓損失最小；CRF 24 和原檔相同（實測比 CRF 20／22 更接近原檔，26 就過不了 LIMITS）
 */
const DERIVED = {
  'hero/3-6_mob.mp4': { from: 'hero/3-6.mp4', w: 832, h: 1080, crf: 24 },
};

/**
 * 每一格都要過的下限（靜止畫面）。同一支影片用和原檔相同的 CRF 重壓（肉眼分不出來）約 VMAF 91.6／SSIM 0.997／PSNR 47.8 dB；
 * CRF 26 是 82.7／0.991／41.1，三項都不過
 */
const LIMITS = { vmaf: 90, ssim: 0.995, psnr: 45 };
const OFFSET_CONTROL = 4;
/** 對照組的 SSIM 至少要比對齊時低這麼多（實測對齊 0.995、偏 1～8px 約 0.84～0.85） */
const CONTROL_DROP = 0.05;

const args = new Set(process.argv.slice(2));
const FORCE = args.has('--force');
const CHECK = args.has('--check');

const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const FFPROBE = FFMPEG.replace(/ffmpeg(\.exe)?$/i, (_, exe) => `ffprobe${exe ?? ''}`);

function run(bin, argv) {
  const r = spawnSync(bin, argv, { encoding: 'utf8', maxBuffer: 64 << 20 });
  if (r.error) throw new Error(`${bin}: ${r.error.message}（設定 FFMPEG 環境變數指到 ffmpeg 執行檔）`);
  if (r.status !== 0) throw new Error(`${bin} ${argv.join(' ')}\n${r.stderr}`);
  return r;
}

const hash = (f) => createHash('sha1').update(readFileSync(f)).digest('hex').slice(0, 16);

function probe(file) {
  const { stdout } = run(FFPROBE, [
    '-v', 'error', '-show_streams', '-show_format',
    '-show_entries', 'frame=pts,key_frame,pict_type', '-of', 'json', file,
  ]);
  const j = JSON.parse(stdout);
  const v = j.streams.find((s) => s.codec_type === 'video');
  return { v, streams: j.streams.length, frames: j.frames };
}

/** 置中裁切的位置（和 optimize.mjs DERIVED 一樣置中；ffmpeg yuv420 需要偶數） */
function cropOf(src, job, dx = 0) {
  const x = (src.v.width - job.w) / 2 + dx;
  const y = (src.v.height - job.h) / 2;
  if (!Number.isInteger(x) || !Number.isInteger(y) || x % 2 || y % 2) throw new Error(`裁切位置不是偶數整數：${x},${y}`);
  return { x, y, filter: `crop=${job.w}:${job.h}:${x}:${y}` };
}

function encode(srcFile, src, job, out) {
  const { filter } = cropOf(src, job);
  const v = src.v;
  run(FFMPEG, [
    '-hide_banner', '-v', 'error', '-y', '-i', srcFile, '-an', '-map_metadata', '-1',
    '-vf', filter,
    '-c:v', 'libx264', '-preset', 'veryslow', '-crf', String(job.crf),
    // 每格都是 keyframe，scrub 才不用從前一個 keyframe 解起
    '-g', '1', '-keyint_min', '1', '-bf', '0',
    '-profile:v', 'high', '-level', (v.level / 10).toFixed(1), '-pix_fmt', v.pix_fmt,
    '-color_range', v.color_range, '-colorspace', v.color_space, '-color_trc', v.color_transfer, '-color_primaries', v.color_primaries,
    '-video_track_timescale', v.time_base.split('/')[1],
    // moov 放前面：還沒下載完就能讀到長度、開始解碼
    '-movflags', '+faststart',
    out,
  ]);
}

/** 1. 結構 */
function checkStructure(src, out, job) {
  const errors = [];
  const same = ['codec_name', 'profile', 'pix_fmt', 'color_range', 'color_space', 'color_transfer', 'color_primaries', 'r_frame_rate', 'time_base', 'nb_frames', 'duration_ts', 'field_order'];
  for (const k of same) if (src.v[k] !== out.v[k]) errors.push(`${k}：原檔 ${src.v[k]}，輸出 ${out.v[k]}`);
  if (out.v.level > src.v.level) errors.push(`level ${out.v.level} 比原檔 ${src.v.level} 高（舊手機可能解不了）`);
  if (out.v.width !== job.w || out.v.height !== job.h) errors.push(`尺寸 ${out.v.width}×${out.v.height}，應為 ${job.w}×${job.h}`);
  if (out.streams !== 1) errors.push(`有 ${out.streams} 條軌（應只有影像）`);
  const pts = (p) => p.frames.map((f) => f.pts).join(',');
  if (pts(src) !== pts(out)) errors.push('每格時間戳和原檔不同（scrub 會停在不同格）');
  const nonKey = out.frames.filter((f) => f.key_frame !== 1).length;
  if (nonKey) errors.push(`${nonKey} 格不是 keyframe`);
  return errors;
}

/** 2. 逐格畫質：libvmaf（含 psnr、float_ssim）每格的分數 */
function measure(srcFile, src, outFile, job, name) {
  const { filter } = cropOf(src, job);
  const [num, den] = src.v.r_frame_rate.split('/').map(Number);
  const fps2 = `${num * 2}/${den}`;
  const log = `${REPORT_DIR}/${name}.vmaf.json`;
  // 每格重複一次：VMAF 的動態特徵取前後兩格的較小值，重複後恆為 0，等於每格都當靜止畫面評分
  run(FFMPEG, [
    '-hide_banner', '-v', 'error', '-i', outFile, '-i', srcFile,
    '-lavfi', `[0:v]fps=${fps2}[d];[1:v]${filter},fps=${fps2}[r];[d][r]libvmaf=feature=name=psnr|name=float_ssim:log_fmt=json:log_path=${log}:n_threads=8`,
    '-f', 'null', '-',
  ]);
  const frames = JSON.parse(readFileSync(log, 'utf8')).frames.filter((_, i) => i % 2 === 0).map((f) => f.metrics);
  const col = (k) => frames.map((m) => m[k]);
  return { vmaf: col('vmaf'), ssim: col('float_ssim'), psnr: col('psnr_y') };
}

/** 3. 對照組：ffmpeg ssim filter 的整體 SSIM（Y） */
function ssimAt(srcFile, src, outFile, job, dx) {
  const { filter } = cropOf(src, job, dx);
  const { stderr } = run(FFMPEG, ['-hide_banner', '-i', outFile, '-i', srcFile, '-lavfi', `[1:v]${filter}[r];[0:v][r]ssim`, '-f', 'null', '-']);
  const m = stderr.match(/SSIM Y:([\d.]+)/);
  if (!m) throw new Error(`讀不到 SSIM：${stderr.slice(-300)}`);
  return Number(m[1]);
}

/** 比對圖：頭、中、尾三格，左原檔裁切、右輸出 */
function snapshots(srcFile, src, outFile, job, name) {
  const { filter } = cropOf(src, job);
  const n = src.frames.length;
  for (const i of [0, Math.floor(n / 2), n - 1]) {
    run(FFMPEG, [
      '-hide_banner', '-v', 'error', '-y', '-i', srcFile, '-i', outFile,
      '-lavfi', `[0:v]${filter},select=eq(n\\,${i})[a];[1:v]select=eq(n\\,${i})[b];[a][b]hstack`,
      '-frames:v', '1', `${REPORT_DIR}/${name}.f${String(i).padStart(2, '0')}.png`,
    ]);
  }
}

function verify(srcFile, outFile, job, name) {
  const src = probe(srcFile);
  const out = probe(outFile);
  const errors = checkStructure(src, out, job);
  const m = measure(srcFile, src, outFile, job, name);
  const min = { vmaf: Math.min(...m.vmaf), ssim: Math.min(...m.ssim), psnr: Math.min(...m.psnr) };
  for (const k of /** @type {const} */ (['vmaf', 'ssim', 'psnr'])) {
    const bad = m[k].map((v, i) => [i, v]).filter(([, v]) => v < LIMITS[k]);
    if (bad.length) errors.push(`${k} 低於 ${LIMITS[k]}：第 ${bad.map(([i, v]) => `${i}（${v.toFixed(3)}）`).join('、')} 格`);
  }
  const aligned = ssimAt(srcFile, src, outFile, job, 0);
  const shifted = ssimAt(srcFile, src, outFile, job, OFFSET_CONTROL);
  if (aligned - shifted < CONTROL_DROP)
    errors.push(`對照組沒有分開：對齊 SSIM ${aligned}，偏 ${OFFSET_CONTROL}px ${shifted}（裁切位置錯了，或驗證失效）`);
  snapshots(srcFile, src, outFile, job, name);
  const report = { file: outFile, crop: cropOf(src, job), limits: LIMITS, min, control: { aligned, shifted }, perFrame: m, errors };
  writeFileSync(`${REPORT_DIR}/${name}.report.json`, JSON.stringify(report, null, 2));
  return { errors, min };
}

const round = (v, d) => Number(v.toFixed(d));

function main() {
  mkdirSync(REPORT_DIR, { recursive: true });
  const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {};
  let failed = false;
  for (const [key, job] of Object.entries(DERIVED)) {
    const srcFile = join(OUT_ROOT, job.from);
    const outFile = join(OUT_ROOT, key);
    const name = key.replace(/[/.]/g, '_');
    const prev = manifest[key];
    const stale = !existsSync(outFile) || !prev || prev.src !== hash(srcFile) || prev.out !== hash(outFile) || prev.crf !== job.crf;
    let target = outFile;
    if (!CHECK && (FORCE || stale)) {
      target = `${REPORT_DIR}/${name}.candidate.mp4`;
      console.log(`轉檔 ${job.from} → ${key}（${job.w}×${job.h}，CRF ${job.crf}）`);
      encode(srcFile, probe(srcFile), job, target);
    } else if (!existsSync(outFile)) {
      console.error(`✗ ${key} 不存在`);
      failed = true;
      continue;
    }
    const { errors, min } = verify(srcFile, target, job, name);
    const line = `VMAF ${min.vmaf.toFixed(1)}／SSIM ${min.ssim.toFixed(4)}／PSNR ${min.psnr.toFixed(1)} dB（每格最低）`;
    if (errors.length) {
      failed = true;
      console.error(`✗ ${key}：${line}\n  ${errors.join('\n  ')}`);
      continue;
    }
    if (target !== outFile) {
      mkdirSync(dirname(outFile), { recursive: true });
      copyFileSync(target, outFile);
      rmSync(target);
    }
    manifest[key] = {
      from: job.from,
      src: hash(srcFile),
      out: hash(outFile),
      crop: `${job.w}x${job.h}`,
      crf: job.crf,
      min: { vmaf: round(min.vmaf, 2), ssim: round(min.ssim, 5), psnr: round(min.psnr, 2) },
    };
    console.log(`✓ ${key}：${line}`);
  }
  if (!CHECK) writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`報告與比對圖：${REPORT_DIR}/`);
  if (failed) process.exit(1);
}

main();
