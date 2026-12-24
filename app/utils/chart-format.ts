// 動態圖表（02 NoTrappedFireChart、03 ViolationFireChart、04 ManpowerChart）的數字寫法，中英文共用。
// #131 設計回饋：所有數字中英文都加千分位逗號；增減寫成「（增加10）（減少19,147）」「(Up 10) (Down 19,147)」，
// 文案樣板在 locales（diff.up／diff.down，{d} 代入絕對值）。年份不經過這裡（2004 不能變 2,004）。

export type CountFormat = (n: number) => string;

/**
 * 千分位格式（1,234）。Intl.NumberFormat 建構成本不低，元件捲動時每格會格式化好幾次，
 * 所以回傳一個重複使用同一個 formatter 的函式，語系變了再重建。
 */
export function createCountFormat(locale: string): CountFormat {
  const nf = new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'zh-TW', { useGrouping: true });
  return (n) => nf.format(n);
}

/** 增減樣板：{d} 代入差額的絕對值 */
export interface DiffCopy {
  up: string;
  down: string;
}

/** 差額 → 「（增加10）」「(Down 19,147)」；0 視為增加 */
export function formatDiff(delta: number, copy: DiffCopy, fmt: CountFormat) {
  return (delta < 0 ? copy.down : copy.up).replace('{d}', fmt(Math.abs(delta)));
}
