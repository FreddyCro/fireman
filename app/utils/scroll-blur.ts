// 捲動模糊（composables/useScrollBlur）的量化與裝置上限。純函式，test/ 直接 import（相對路徑）。
//
// 效能：CSS filter: blur() 每換一次半徑就要重算整個元素的模糊（dpr 3 的手機上是 3 倍邊長的像素，WebKit 特別貴）。
// 原本每幀寫 blur(x.xxpx)，捲過一段 10px 的範圍要重算上百次；量化成 BLUR_STEP 一階、值沒變就不寫，只重算約 10 次。

import type { Device } from './get-device';

/** 模糊半徑一階（px）：1px 一階在 10px 範圍內換 10 次，肉眼看不出階梯（比較過 0.5px，見 architecture/scroll-timing.md） */
export const BLUR_STEP = 1;

/**
 * Mob 的起始模糊上限（px）。Mob 大標字身約 40px（pc 約 57px），blur(10px) 會糊成看不出字形的色塊、
 * 6px 才接近 pc 10px 的「失焦」程度；半徑小、重算次數也少（6 次）
 */
export const MOB_MAX_BLUR = 6;

/** 依裝置取起始模糊半徑：Mob 封頂 MOB_MAX_BLUR，其他照元件給的 maxBlur */
export function maxBlurFor(maxBlur: number, device: Device) {
  return device === 'mob' ? Math.min(maxBlur, MOB_MAX_BLUR) : maxBlur;
}

/** 半徑量化到 step 的倍數（四捨五入）；≤ 0、NaN 都回 0 */
export function quantizeBlur(px: number, step = BLUR_STEP) {
  if (!(px > 0) || !(step > 0)) return 0;
  return Math.round(px / step) * step;
}

/** 捲動進度 → 量化後的半徑：進度 0 → clearAt 從 maxBlur 線性清到 0，之後維持 0 */
export function blurAt(progress: number, clearAt: number, maxBlur: number, step = BLUR_STEP) {
  const t = clearAt > 0 ? Math.min(Math.max(progress / clearAt, 0), 1) : 1;
  return quantizeBlur(maxBlur * (1 - t), step);
}

/** 量化後的半徑 → filter 值；0 用 none（blur(0px) 仍是一個 filter，瀏覽器照樣走濾鏡流程） */
export function blurFilter(px: number) {
  return px > 0 ? `blur(${px}px)` : 'none';
}

/**
 * will-change 只在模糊動畫進行中（ScrollTrigger 範圍內、半徑 > 0）加上 filter，範圍外拿掉，避免常駐合成層吃記憶體。
 * base 是元素 CSS 原本的 will-change（如 PinText 的 opacity），回傳要寫進 inline style 的值（'' ＝ 回到 CSS 的值）
 */
export function willChangeWith(base: string, on: boolean) {
  if (!on) return '';
  return !base || base === 'auto' ? 'filter' : `${base}, filter`;
}
