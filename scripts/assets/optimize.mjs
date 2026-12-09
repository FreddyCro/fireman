#!/usr/bin/env node
/**
 * 點陣圖壓縮：assets-src/img/** 原始檔 → public/img/** 的 webp ＋ fallback（jpg / png）。
 * 設計見 architecture/2026-12-08-image-optimization-design.md。
 *
 *   node scripts/assets/optimize.mjs            # 收進新交件＋轉檔（只轉新的或改過的）
 *   node scripts/assets/optimize.mjs --dry-run  # 只印計畫
 *   node scripts/assets/optimize.mjs --force    # 全部重轉
 *
 * 流程：
 *   1. 收件：public/img 裡「沒有對應 webp」的 jpg / png 視為新交件（normalize.mjs 剛搬進來的），
 *      移到 assets-src/img 同路徑。原始檔不部署，留著之後重壓用。
 *   2. 轉檔：assets-src/img 每個原始檔輸出兩份到 public/img：
 *      ・<name>.webp：給支援 webp 的瀏覽器（幾乎所有讀者）
 *      ・fallback：jpg 原檔 → 壓過的 jpg；png 原檔 → 縮圖後的 png；
 *        webp 原檔（hero）→ 有透明輸出 png、沒有輸出 jpg。
 *   程式裡的路徑一律寫 fallback 的檔名（.jpg / .png），webp 路徑由 utils/webp.ts 的 webpOf() 推出來：
 *   <img> 用 <picture> 讓瀏覽器挑，canvas 場景執行時偵測支援再換副檔名。
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, sep } from 'node:path';
import sharp from 'sharp';

const SRC_ROOT = 'assets-src/img';
const OUT_ROOT = 'public/img';
const RASTER = new Set(['.jpg', '.jpeg', '.png']);
const SOURCE = new Set([...RASTER, '.webp']);

/**
 * 畫質 q90（2026-12-08 決定）：q100 的 webp 比 q82 的 jpg 還大（全部 33MB 對 19MB）、hero 完全沒變小；
 * lossless 和原檔差不多大（超哥 1574KB → 1482KB）。q90 肉眼和原圖分不出來，超哥仍省約 80%。
 * fallback 的 jpg 也用 90，舊裝置看到的畫質和 webp 一致。smartSubsample 讓橘紅色火焰邊緣不糊。
 */
const WEBP = { quality: 90, alphaQuality: 100, effort: 6, smartSubsample: true };
const JPEG = { quality: 90, mozjpeg: true };
const PNG = { compressionLevel: 9, effort: 10 };

/** 寬度上限（px，不放大）。預設 2000；版面上顯示很小的照片縮到「顯示寬 × 2」左右 */
const DEFAULT_MAX_W = 2000;
const MAX_W = {
  'no-trapped/profile-chang': 800, // 直式照，中文 168×204、英文 pc 194×236（交件 336 寬，不會縮）
  'no-trapped/meifu-1': 1000, // 相簿單張最寬 402（pc）
  'no-trapped/meifu-2': 1000,
};

const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const FORCE = args.includes('--force');

const walk = (dir, out = []) => {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
};
const posix = (p) => p.split(sep).join('/');
const kb = (n) => `${Math.round(n / 1024)}KB`.padStart(8);
const stem = (p) => p.replace(/\.[^.]+$/, '');

// ── 1. 收件 ──
const incoming = walk(OUT_ROOT).filter(
  (f) => RASTER.has(extname(f).toLowerCase()) && !existsSync(`${stem(f)}.webp`),
);
for (const f of incoming) {
  const dest = join(SRC_ROOT, relative(OUT_ROOT, f));
  console.log(`收件  ${posix(f)} → ${posix(dest)}`);
  if (DRY) continue;
  mkdirSync(dirname(dest), { recursive: true });
  renameSync(f, dest);
}

// ── 2. 轉檔 ──
const sources = walk(SRC_ROOT).filter((f) => SOURCE.has(extname(f).toLowerCase()));
if (DRY) for (const f of incoming) sources.push(join(SRC_ROOT, relative(OUT_ROOT, f)));

/** fallback 的副檔名：jpg / png 原檔沿用；webp 原檔看有沒有透明 */
async function fallbackExt(src) {
  const ext = extname(src).toLowerCase();
  if (ext !== '.webp') return ext;
  const { hasAlpha } = await sharp(src).metadata();
  return hasAlpha ? '.png' : '.jpg';
}

/** 寫檔；重壓沒比較小、又沒縮圖時照原檔複製（避免越壓越大） */
function write(out, buf, src, sameFormat, resized) {
  mkdirSync(dirname(out), { recursive: true });
  if (sameFormat && !resized && buf.length >= statSync(src).size) {
    copyFileSync(src, out);
    return true;
  }
  writeFileSync(out, buf);
  return false;
}

let before = 0;
let after = 0;
let afterFallback = 0;
let done = 0;
for (const src of sources.sort()) {
  const rel = posix(relative(SRC_ROOT, src));
  const key = stem(rel);
  const fbExt = DRY && !existsSync(src) ? extname(rel) : await fallbackExt(src);
  const outWebp = join(OUT_ROOT, `${key}.webp`);
  const outFb = join(OUT_ROOT, `${key}${fbExt}`);
  const fresh = (o) => existsSync(o) && existsSync(src) && statSync(o).mtimeMs >= statSync(src).mtimeMs;
  if (!FORCE && fresh(outWebp) && fresh(outFb)) continue;

  if (DRY) {
    console.log(`轉檔  ${rel} → ${key}.webp ＋ ${key}${fbExt}`);
    continue;
  }

  const srcExt = extname(src).toLowerCase();
  const maxW = MAX_W[key] ?? DEFAULT_MAX_W;
  const { width = 0 } = await sharp(src).metadata();
  const resized = width > maxW;
  const base = () => sharp(src).resize({ width: maxW, withoutEnlargement: true });

  const webpBuf = await base().webp(WEBP).toBuffer();
  const webpKept = write(outWebp, webpBuf, src, srcExt === '.webp', resized);

  const fbBuf = fbExt === '.png' ? await base().png(PNG).toBuffer() : await base().jpeg(JPEG).toBuffer();
  const fbKept = write(outFb, fbBuf, src, srcExt === fbExt || (srcExt === '.jpeg' && fbExt === '.jpg'), resized);

  const srcSize = statSync(src).size;
  before += srcSize;
  after += statSync(outWebp).size;
  afterFallback += statSync(outFb).size;
  done++;
  const note = [webpKept && 'webp 照原檔', fbKept && 'fallback 照原檔'].filter(Boolean).join('、');
  console.log(
    `${kb(srcSize)} → webp ${kb(statSync(outWebp).size)}  ${fbExt.slice(1)} ${kb(statSync(outFb).size)}  ${rel}${note ? `（${note}）` : ''}`,
  );
}

if (!DRY) {
  const pct = (n) => (before ? Math.round((1 - n / before) * 100) : 0);
  console.log(`\n轉了 ${done} 個檔：原始 ${kb(before).trim()}`);
  console.log(`  webp     ${kb(after).trim()}（-${pct(after)}%）`);
  console.log(`  fallback ${kb(afterFallback).trim()}（-${pct(afterFallback)}%）`);
}
