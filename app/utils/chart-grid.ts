// 動態圖表（02、03、04）點陣的整數像素格子。
// #131 設計回饋（1223）：「元素沒有上下左右都等距，有摩爾紋」。原因是點距換成裝置像素後不是整數
// （例如 dpr 1.5 時 02 的上下點距 1.92 × 1.5 = 2.87px），逐顆四捨五入對齊像素，就變成 3px、3px…偶爾 2px，
// 點只有 2px 大，2px 那排就黏在一起，整片看起來一條條的。改成點距先取整數像素、左右上下同一個值，
// 每顆點都是「原點 + 第幾欄 × 點距」，所有間距一模一樣。

/**
 * 理想點距（裝置像素，可能有小數）→ 整數點距。四捨五入；四捨五入後比理想值大超過 maxGrow 倍
 * （版面放不下：點陣會壓到上面的年份）就改無條件捨去。至少 1。
 */
export function gridPitch(ideal: number, maxGrow = Infinity) {
  const r = Math.round(ideal);
  return Math.max(1, r <= ideal * maxGrow ? r : Math.floor(ideal));
}

/** 點的邊長（裝置像素）：照設計稿的「點 / 點距」比例，至少 1、至少留 1px 間距（點距 1 時只能整片填滿） */
export function gridDot(pitch: number, ratio: number) {
  if (pitch <= 1) return 1;
  return Math.min(pitch - 1, Math.max(1, Math.round(pitch * ratio)));
}

/** CSS px 的點距 → 裝置像素的整數倍（無條件捨去，不會比原本大、放得下）；min 是 CSS px 下限 */
export function snapPitch(v: number, dpr: number, min: number) {
  return Math.max(Math.ceil(min * dpr - 1e-9), Math.floor(v * dpr + 1e-9)) / dpr;
}
