// 捲動進度的平滑（紐時做法）：每個 tick 把 progress 往 target 拉近 1 − e^(−dt/τ)，
// 跟幀率無關（一個 32ms 的 tick 等於兩個 16ms 的 tick）。usePaperScene 的 tick 用它，hero 與 02 超哥逃跑共用。

/**
 * 平滑時間常數（ms）：越小追得越快，等速捲動時畫面大約落後 τ。
 * 1224 舊手機量測（設計師回饋第 11 列「開頭靜態圖捲動速度」）：production build、CPU 降速 6 倍、360×640，
 * 80 → 40 後等速捲動落後 73 → 33ms，手指停下後畫面追上的時間 0.31 → 0.14 秒（4 倍降速也是 0.31 → 0.14），fps 不變。
 * 代價是幀時間不平均時進度變化較跳，量測中看不出差別。要改回原本較黏的手感，把這裡改回 80。
 */
export const SMOOTH_TAU = 40;

/** 差距小於這個值就直接對齊 target，免得一直做極小的更新 */
export const SMOOTH_SNAP = 1e-4;

/** 一個 tick 後的進度：current 往 target 平滑靠近 dtMs 毫秒 */
export function smoothProgress(current: number, target: number, dtMs: number, tau = SMOOTH_TAU): number {
  const diff = target - current;
  if (Math.abs(diff) < SMOOTH_SNAP) return target;
  return current + diff * (1 - Math.exp(-dtMs / tau));
}
