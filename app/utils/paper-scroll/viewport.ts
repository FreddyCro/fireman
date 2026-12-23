// 照紐時的做法處理手機網址列：舞台高度用 lvh（網址列收起時的高度，伸縮時不變），
// 安全高度用 documentElement.clientHeight（也不隨網址列變），
// 觸控裝置上「只有高度變」的 resize 一律忽略。純函式放前面，DOM 相關放後面。
import type { FitMode } from './types';

export interface ViewportInfo {
  width: number;
  /** 舞台／canvas 高度（lvh） */
  stageHeight: number;
  /** 網址列出現時也看得到的高度，字幕與重要元素放這裡面 */
  safeHeight: number;
  dpr: number;
}

export function needsRelayout(prev: ViewportInfo, next: ViewportInfo, isTouch: boolean): boolean {
  if (next.width !== prev.width || next.dpr !== prev.dpr) return true;
  const heightChanged = next.stageHeight !== prev.stageHeight || next.safeHeight !== prev.safeHeight;
  return heightChanged && !isTouch;
}

export interface CoverTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

/** 設計畫布 → 舞台的 cover 縮放；anchor 預設靠上置中，手機上被裁的是左右、被網址列蓋的是底部 */
export function coverTransform(
  design: { w: number; h: number },
  stage: { w: number; h: number },
  anchor: { x: number; y: number } = { x: 0.5, y: 0 },
): CoverTransform {
  return fitTransform(design, stage, 'cover', anchor);
}

/** 設計畫布 → 舞台的縮放，fit 規則見 FitMode */
export function fitTransform(
  design: { w: number; h: number },
  stage: { w: number; h: number },
  fit: FitMode = 'cover',
  anchor: { x: number; y: number } = { x: 0.5, y: 0 },
  maxCrop = 0.25,
  maxScale = Infinity,
): CoverTransform {
  const cover = Math.max(stage.w / design.w, stage.h / design.h);
  const contain = Math.min(stage.w / design.w, stage.h / design.h);
  // cover 時被裁的那一軸只看得到 contain/cover 這麼多
  const fitted = fit === 'contain' || (fit === 'smart' && 1 - contain / cover > maxCrop) ? contain : cover;
  const scale = Math.min(fitted, maxScale);
  return {
    scale,
    offsetX: (stage.w - design.w * scale) * anchor.x,
    offsetY: (stage.h - design.h * scale) * anchor.y,
  };
}

/** 舞台 canvas 的 dpr 上限：一般裝置 2；低階裝置 1.5（見 isLowEndDevice） */
export const CANVAS_DPR_MAX = 2;
export const CANVAS_DPR_MAX_LOW_END = 1.5;

/**
 * 低階裝置：記憶體 ≤ 4GB 或 CPU ≤ 4 核。deviceMemory 只有 Chromium 有（Safari、Firefox 是 undefined，只看核心數）；
 * 兩個都拿不到就當一般裝置
 */
export function isLowEndDevice(nav: { deviceMemory?: number; hardwareConcurrency?: number }): boolean {
  const mem = nav.deviceMemory;
  const cores = nav.hardwareConcurrency;
  return (mem !== undefined && mem > 0 && mem <= 4) || (cores !== undefined && cores > 0 && cores <= 4);
}

/**
 * 舞台 canvas 用的 dpr：滿版 canvas 每幀整張重畫，像素數 ∝ dpr²；低階機（例：Adreno 509）2 → 1.5 約省 44% 的填充量。
 * 文字是 DOM，不受影響；插畫在 1.5 倍下仍比 1 倍清楚
 */
export function canvasDpr(dpr: number, nav: { deviceMemory?: number; hardwareConcurrency?: number }): number {
  return Math.min(dpr || 1, isLowEndDevice(nav) ? CANVAS_DPR_MAX_LOW_END : CANVAS_DPR_MAX);
}

/** 設計畫布在舞台上實際看得到的矩形（舞台 CSS px），文字 overlay 對齊用 */
export function visibleDesignRect(t: CoverTransform, design: { w: number; h: number }, stage: { w: number; h: number }) {
  const x = Math.max(0, t.offsetX);
  const y = Math.max(0, t.offsetY);
  return {
    x,
    y,
    w: Math.min(stage.w, t.offsetX + design.w * t.scale) - x,
    h: Math.min(stage.h, t.offsetY + design.h * t.scale) - y,
  };
}

// ───────────── 以下需要 DOM ─────────────

export const isTouchDevice = () =>
  typeof window !== 'undefined' && window.matchMedia('(hover: none) and (pointer: coarse)').matches;

let probe: HTMLDivElement | undefined;

/** 用隱藏元素量 100lvh；不支援 lvh 的瀏覽器會丟掉第二個 height 退回 100vh */
export function measureLvh(): number {
  if (!probe) {
    probe = document.createElement('div');
    probe.style.cssText =
      'position:fixed;top:0;left:0;width:0;visibility:hidden;pointer-events:none;height:100vh;height:100lvh';
    document.documentElement.appendChild(probe);
  }
  return probe.offsetHeight;
}

let svhProbe: HTMLDivElement | undefined;

/** 用隱藏元素量 100svh；不支援 svh 的瀏覽器退回 100vh */
export function measureSvh(): number {
  if (!svhProbe) {
    svhProbe = document.createElement('div');
    svhProbe.style.cssText =
      'position:fixed;top:0;left:0;width:0;visibility:hidden;pointer-events:none;height:100vh;height:100svh';
    document.documentElement.appendChild(svhProbe);
  }
  return svhProbe.offsetHeight;
}

export function readViewport(): ViewportInfo {
  return {
    width: document.documentElement.clientWidth,
    stageHeight: measureLvh(),
    safeHeight: document.documentElement.clientHeight,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
  };
}

/**
 * 固定高度單位（SCSS 的 stable-vh()）。App 內建瀏覽器（LINE 等 WebView）收合工具列時會改 WebView 高度，
 * vh／lvh／svh 一起變；跑道、間距改用這個值，觸控裝置上只有寬度或 DPR 變才更新。
 * 見 architecture/2026-12-09-inapp-webview-vh-design.md
 */
export const STABLE_VH_VAR = '--stable-vh';
/** svh 基準的固定單位（SCSS 的 stable-svh()）：取代原本寫 svh 的地方 */
export const STABLE_SVH_VAR = '--stable-svh';

/** 視窗高度（px）的 1/100，單位 px */
export function stableUnit(px: number): string {
  return `${px / 100}px`;
}

/** 1 個固定高度單位＝lvh 的 1/100（px） */
export function stableVhUnit(vp: ViewportInfo): string {
  return stableUnit(vp.stageHeight);
}

/** debounce 的 resize 監聽；立刻先呼叫一次 onChange。回傳停止函式 */
export function watchViewport(onChange: (vp: ViewportInfo) => void, wait = 150): () => void {
  const touch = isTouchDevice();
  let last = readViewport();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const check = () => {
    const next = readViewport();
    if (!needsRelayout(last, next, touch)) return;
    last = next;
    onChange(next);
  };
  const onResize = () => {
    clearTimeout(timer);
    timer = setTimeout(check, wait);
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  onChange(last);
  return () => {
    clearTimeout(timer);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onResize);
  };
}

/**
 * 尺寸沒變就不動（重設 canvas.width 會清空畫布）；回傳是否有改。
 * 要同時比 CSS 尺寸：瀏覽器縮放時 dpr 與 CSS 尺寸反向變動，裝置像素數可能剛好相同。
 */
export function fitCanvas(canvas: HTMLCanvasElement, vp: ViewportInfo): boolean {
  const w = Math.round(vp.width * vp.dpr);
  const h = Math.round(vp.stageHeight * vp.dpr);
  const cssW = `${vp.width}px`;
  const cssH = `${vp.stageHeight}px`;
  if (canvas.width === w && canvas.height === h && canvas.style.width === cssW && canvas.style.height === cssH) {
    return false;
  }
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  canvas.style.width = cssW;
  canvas.style.height = cssH;
  canvas.getContext('2d')?.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0);
  return true;
}
