// 開場 Loading（設計師回饋 1222 第 123 列，Figma「修改｜增加 Loading畫面」）的純函式與時間設定。
// 百分比 ＝ hero 首屏的圖載完幾個（見 usePaperScene 的 onLoadProgress、paper-scroll/assets.ts loadingGate，影片不等）；畫面上的數字用 stepDisplay 平滑追上去。
// 元件在 ui/AppLoading.vue，狀態在 composables/useLoading.ts。

/** 數字到 100 之後停多久才開始淡出（ms） */
export const LOADING_HOLD_MS = 300;
/** 淡出長度（ms） */
export const LOADING_FADE_MS = 400;
/**
 * 保險絲（ms）：hero 沒回報、或素材一直卡住時，最多擋這麼久就放行。
 * 鎖住而畫面上沒有東西在動是必須自動解開的狀態；素材沒到的部分場景會照常補上
 */
export const LOADING_MAX_WAIT_MS = 20_000;
/** 畫面上的數字最低每 ms 前進多少（%）：0 → 100 最慢約 0.8 秒 */
export const LOADING_MIN_RATE = 100 / 800;
/** 差距大時的追趕係數（每 ms） */
const CATCH_UP = 1 / 120;

/** 載完 done／total 個 → 0～100 的整數；全部載完才是 100 */
export function loadingPercent(done: number, total: number): number {
  if (total <= 0) return 0;
  if (done >= total) return 100;
  return Math.max(0, Math.min(99, Math.floor((done / total) * 100)));
}

/** 畫面上的數字往 target 走一幀：不超過、不倒退；每幀至少走最低速度，差距大時按比例追 */
export function stepDisplay(display: number, target: number, dtMs: number): number {
  if (display >= target) return display;
  const step = Math.max(LOADING_MIN_RATE * dtMs, (target - display) * (1 - Math.exp(-dtMs * CATCH_UP)));
  return Math.min(target, display + step);
}
