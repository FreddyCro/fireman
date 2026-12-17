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
 *   1. 收件：public/img 裡的 jpg / png 符合下列任一條，視為新交件，移到 assets-src/img 同路徑
 *      （原始檔不部署，留著之後重壓用；同名但副檔名不同的舊原始檔一併移除）：
 *      ・沒有對應的 webp（normalize.mjs 剛搬進來的）；但內容就是上次輸出的 fallback 時不算
 *        （只是 webp 被刪掉，收進去會拿壓過的圖蓋掉原始檔），只重轉
 *      ・內容和上次輸出的不同（直接覆蓋 public/img 的舊圖，見 MANIFEST）
 *      底線開頭的資料夾（normalize.mjs 的 _review/）是待人工確認的檔，不收也不轉。
 *   2. 轉檔：assets-src/img 每個原始檔（＋ DERIVED 的衍生版本）輸出兩份到 public/img：
 *      ・<name>.webp：給支援 webp 的瀏覽器（幾乎所有讀者）
 *      ・fallback：jpg 原檔 → 壓過的 jpg；png 原檔 → 縮圖後的 png；
 *        webp 原檔（hero）→ 有透明輸出 png、沒有輸出 jpg。
 *   程式裡的路徑一律寫 fallback 的檔名（.jpg / .png），webp 路徑由 utils/webp.ts 的 webpOf() 推出來：
 *   <img> 用 <picture> 讓瀏覽器挑，canvas 場景執行時偵測支援再換副檔名。
 */
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, sep } from 'node:path';
import sharp from 'sharp';

const SRC_ROOT = 'assets-src/img';
const OUT_ROOT = 'public/img';
/**
 * 每個輸出上次轉檔的指紋：{ key: { src, webp, fallback, ext } }（sha1 前 16 碼）。
 * 判斷要不要重轉看內容、不看 mtime（git checkout 會把 mtime 全改成當下），
 * 也靠它認出「public/img 的 fallback 被直接換掉」。跟著原始檔一起進版控。
 */
const MANIFEST = 'assets-src/optimize-manifest.json';
const RASTER = new Set(['.jpg', '.jpeg', '.png']);
const SOURCE = new Set([...RASTER, '.webp']);

/**
 * 畫質：fallback 的 jpg 用 q90（2026-12-08 決定，肉眼和原圖分不出來）。
 * webp 從 q90 開始，檔案不比 fallback 小就每次降 5 重壓，最低 q75（2026-12-10 code review）：
 * 這批插畫顆粒多，webp q90 常比 jpg q90 還大（hero 3-1：584KB 對 421KB），而 webp q80～85 和 jpg q90 看起來一樣。
 * smartSubsample 讓橘紅色火焰邊緣不糊。
 * 透明度維持 alphaQuality 100：實測 90 反而比 100 大一點（超哥腳 pc 458KB 對 411KB、火 398KB 對 393KB），
 * 80 才會變小但柔邊的透明度會出現色階；只有整片雜訊顆粒的暗角框另外降（ALPHA_Q）。
 * 降到 q75 還是比 fallback 大（純色＋透明的文字圖，png 本來就小）就改出無損 webp。
 */
const WEBP_QUALITY = [90, 85, 80, 75];
const WEBP = { alphaQuality: 100, effort: 6, smartSubsample: true };
const JPEG = { quality: 90, mozjpeg: true };
const PNG = { compressionLevel: 9, effort: 10 };

/**
 * 透明度畫質（key → alphaQuality）。超哥腳踩水的效果框是整片雜訊顆粒的透明度，100 時 webp 390KB；
 * 60 和原圖並排看顆粒幾乎一樣（40 起顆粒明顯變粗），pc 降到約 130KB
 */
const ALPHA_Q = {
  'no-trapped/escape/frame_pc': 60,
  'no-trapped/escape/frame_pad': 60,
};

/**
 * webp 起始畫質（符合的 key 從這裡開始往下試）。超哥逃跑 6-1～6-3 是滿版圖（pc 2000×1125、pad 1536×2048），
 * 1209 交件後超哥下載量比 0.3.1 壓完時多將近一倍（2026-12-10 code review）；並排看 q80 顆粒和原圖幾乎一樣、q75 開始糊。
 * pc／pad／mob 三張合計約少 220／300／125KB
 */
const WEBP_START = [[/^no-trapped\/escape\/story6-\d_run_/, 80]];

/** 寬度上限（px，不放大）。預設 2000；版面上顯示很小的照片縮到「顯示寬 × 2」左右 */
const DEFAULT_MAX_W = 2000;
const MAX_W = {
  'no-trapped/profile-chang': 800, // 直式照，中文 168×204、英文 pc 194×236（交件 336 寬，不會縮）
  'no-trapped/meifu-1': 1000, // 相簿單張最寬 402（pc）
  'no-trapped/meifu-2': 1000,
};

/**
 * 衍生版本：同一張原始檔另外輸出一份置中裁切（輸出 key → 來源 key、裁切比例 寬/高、輸出高度）。
 * 原始檔換了會跟著重轉；不要手動改 public/img 裡的衍生檔。
 *
 * hero 2-1（1217 交件起）、2-2、3-1～3-6 是 16:9 橫式（cover: 'stage'），手機高度頂滿、左右裁掉，只看得到中間約 26%：
 * mob 改載置中裁成 3:4 的版本（app/utils/01.hero/scene.ts 的 wide()），畫面和原本裁出來的一樣，
 * 下載量約剩 4 成。取 3:4 而不是 9:16：mob 是寬度 ≤767 的所有視窗，舞台比例到 3:4 為止構圖都和原本相同。
 * 高度 1124（橫式版縮到 2000 寬是 1126）：要讓輸出剛好 3:4（843×1124）。引擎依寬度換算來源高度（cellH × 檔案寬 / cellW），
 * 845×1126 這種差一點的比例會算出比檔案高 0.7px、底部少畫一條細縫（test/hero-mob-crop.spec.ts 檢查）。
 */
const HERO_MOB = { aspect: 3 / 4, height: 1124 };
const DERIVED = Object.fromEntries(
  ['2-1', '2-2', '3-1', '3-2', '3-3', '3-4', '3-5', '3-6'].map((n) => [`hero/${n}_mob`, { from: `hero/${n}`, ...HERO_MOB }]),
);

const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const FORCE = args.includes('--force');

/** 走訪檔案；底線開頭的資料夾（_review）跳過 */
const walk = (dir, out = []) => {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) {
      if (!e.name.startsWith('_')) walk(full, out);
    } else out.push(full);
  }
  return out;
};
const posix = (p) => p.split(sep).join('/');
const kb = (n) => `${Math.round(n / 1024)}KB`.padStart(8);
const stem = (p) => p.replace(/\.[^.]+$/, '');
const hash = (p) => createHash('sha1').update(readFileSync(p)).digest('hex').slice(0, 16);

const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {};
const nextManifest = {};

/** 同 key（路徑去副檔名）的原始檔 */
const sourcesOf = (key) =>
  [...SOURCE].map((ext) => join(SRC_ROOT, `${key}${ext}`)).filter((p) => existsSync(p));

// ── 1. 收件 ──
const incoming = [];
for (const f of walk(OUT_ROOT)) {
  if (!RASTER.has(extname(f).toLowerCase())) continue;
  const key = stem(posix(relative(OUT_ROOT, f)));
  const m = manifest[key];
  const ours = m && extname(f).toLowerCase() === m.ext && hash(f) === m.fallback;
  if (ours) continue;
  if (!existsSync(`${stem(f)}.webp`)) {
    incoming.push({ f, key, why: '新交件' });
    continue;
  }
  if (!m || extname(f).toLowerCase() !== m.ext) continue;
  if (DERIVED[key]) {
    console.warn(`略過  ${posix(f)}：衍生檔被改過，要換圖請換原始檔 ${DERIVED[key].from}`);
    continue;
  }
  incoming.push({ f, key, why: '換圖' });
}
for (const { f, key, why } of incoming) {
  const dest = join(SRC_ROOT, relative(OUT_ROOT, f));
  const old = sourcesOf(key).filter((p) => p !== dest);
  console.log(`收件（${why}）  ${posix(f)} → ${posix(dest)}${old.length ? `（移除舊原始檔 ${old.map(posix).join('、')}）` : ''}`);
  if (DRY) continue;
  for (const p of old) rmSync(p);
  mkdirSync(dirname(dest), { recursive: true });
  renameSync(f, dest);
}

// ── 2. 轉檔 ──
/** @type {{ key: string, src: string, crop?: { aspect: number, height: number } }[]} */
const jobs = walk(SRC_ROOT)
  .filter((f) => SOURCE.has(extname(f).toLowerCase()))
  .map((src) => ({ key: stem(posix(relative(SRC_ROOT, src))), src }));
// dry-run 沒真的搬：新交件補進計畫（換圖的舊原始檔還在，同 key 換成新路徑）
if (DRY)
  for (const { f, key } of incoming) {
    const i = jobs.findIndex((j) => j.key === key);
    if (i >= 0) jobs.splice(i, 1);
    jobs.push({ key, src: join(SRC_ROOT, relative(OUT_ROOT, f)) });
  }
for (const [key, d] of Object.entries(DERIVED)) {
  const [src] = sourcesOf(d.from);
  if (!src) throw new Error(`DERIVED ${key}：找不到原始檔 ${d.from}`);
  jobs.push({ key, src, crop: { aspect: d.aspect, height: d.height } });
}

/** fallback 的副檔名：jpg / png 原檔沿用；webp 原檔看有沒有透明 */
async function fallbackExt(src) {
  const ext = extname(src).toLowerCase();
  if (ext === '.jpeg') return '.jpg';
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
for (const job of jobs.sort((a, b) => a.key.localeCompare(b.key))) {
  const { key, src, crop } = job;
  const exists = existsSync(src);
  const fbExt = DRY && !exists ? extname(src).toLowerCase() : await fallbackExt(src);
  const outWebp = join(OUT_ROOT, `${key}.webp`);
  const outFb = join(OUT_ROOT, `${key}${fbExt}`);
  // 指紋：原始檔內容（衍生版本再加上裁切參數）
  const sig = exists ? `${hash(src)}${crop ? `|${JSON.stringify(crop)}` : ''}` : '';
  const m = manifest[key];
  const upToDate =
    !FORCE &&
    m &&
    m.src === sig &&
    m.ext === fbExt &&
    existsSync(outWebp) &&
    existsSync(outFb) &&
    hash(outWebp) === m.webp &&
    hash(outFb) === m.fallback;
  if (upToDate) {
    nextManifest[key] = m;
    continue;
  }

  if (DRY) {
    console.log(`轉檔  ${key}${crop ? `（由 ${posix(relative(SRC_ROOT, src))} 裁切）` : ''} → ${key}.webp ＋ ${key}${fbExt}`);
    if (m) nextManifest[key] = m;
    continue;
  }

  const srcExt = extname(src).toLowerCase();
  const maxW = MAX_W[key] ?? DEFAULT_MAX_W;
  const { width = 0, height = 0 } = await sharp(src).metadata();
  let base;
  let resized;
  if (crop) {
    // 置中裁出 aspect 的範圍，再縮到 crop.height 高
    const cw = Math.min(width, Math.round(height * crop.aspect));
    const region = { left: Math.round((width - cw) / 2), top: 0, width: cw, height };
    base = () => sharp(src).extract(region).resize({ height: crop.height, withoutEnlargement: true });
    resized = true;
  } else {
    base = () => sharp(src).resize({ width: maxW, withoutEnlargement: true });
    resized = width > maxW;
  }

  // 先出 fallback：webp 要比它小
  const fbBuf = fbExt === '.png' ? await base().png(PNG).toBuffer() : await base().jpeg(JPEG).toBuffer();
  const fbKept = write(outFb, fbBuf, src, srcExt === fbExt || (srcExt === '.jpeg' && fbExt === '.jpg'), resized);
  const fbSize = statSync(outFb).size;

  let webpBuf;
  let q;
  const start = WEBP_START.find(([re]) => re.test(key))?.[1] ?? WEBP_QUALITY[0];
  for (q of WEBP_QUALITY.filter((x) => x <= start)) {
    webpBuf = await base()
      .webp({ ...WEBP, quality: q, alphaQuality: ALPHA_Q[key] ?? WEBP.alphaQuality })
      .toBuffer();
    if (webpBuf.length < fbSize) break;
  }
  if (webpBuf.length >= fbSize) {
    const lossless = await base().webp({ lossless: true, effort: 6 }).toBuffer();
    if (lossless.length < webpBuf.length) {
      webpBuf = lossless;
      q = 'lossless';
    }
  }
  const webpKept = write(outWebp, webpBuf, src, srcExt === '.webp', resized);
  const webpSize = statSync(outWebp).size;

  nextManifest[key] = { src: sig, webp: hash(outWebp), fallback: hash(outFb), ext: fbExt };

  const srcSize = statSync(src).size;
  before += srcSize;
  after += webpSize;
  afterFallback += fbSize;
  done++;
  const note = [
    q !== start && `webp ${q === 'lossless' ? '無損' : `q${q}`}`,
    webpSize >= fbSize && '⚠ webp 沒有比 fallback 小',
    webpKept && 'webp 照原檔',
    fbKept && 'fallback 照原檔',
  ]
    .filter(Boolean)
    .join('、');
  console.log(`${kb(srcSize)} → webp ${kb(webpSize)}  ${fbExt.slice(1)} ${kb(fbSize)}  ${key}${note ? `（${note}）` : ''}`);
}

if (!DRY) {
  const sorted = Object.fromEntries(Object.entries(nextManifest).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(MANIFEST, `${JSON.stringify(sorted, null, 2)}\n`);
  const pct = (n) => (before ? Math.round((1 - n / before) * 100) : 0);
  console.log(`\n轉了 ${done} 個檔：原始 ${kb(before).trim()}`);
  console.log(`  webp     ${kb(after).trim()}（-${pct(after)}%）`);
  console.log(`  fallback ${kb(afterFallback).trim()}（-${pct(afterFallback)}%）`);
}
