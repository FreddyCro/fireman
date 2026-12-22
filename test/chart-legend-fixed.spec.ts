// #133：mob 長條圖平移時圖例要固定不動，所以圖例不能放在跟著長條 translateX 的 __plot 裡。
// 檢查元件 template：圖例的 <p> 不在 __plot 那個 <div> 的範圍內。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/** template 裡 `${block}__plot` 那個 <div> 的 [開始, 結束)；用 <div>／</div> 計數找對應的結束標籤 */
function plotRange(src: string, block: string): [number, number] {
  const start = src.search(new RegExp(`<div\\s[^>]*class="${block}__plot"`));
  if (start < 0) throw new Error(`${block}__plot not found`);
  const tag = /<div[\s>]|<\/div>/g;
  tag.lastIndex = start;
  let depth = 0;
  for (let m = tag.exec(src); m; m = tag.exec(src)) {
    depth += m[0] === '</div>' ? -1 : 1;
    if (depth === 0) return [start, m.index + m[0].length];
  }
  throw new Error(`${block}__plot not closed`);
}

function legendInPlot(src: string, block: string) {
  const legend = src.search(new RegExp(`class="${block}__legend"`));
  if (legend < 0) throw new Error(`${block}__legend not found`);
  const [a, b] = plotRange(src, block);
  return a <= legend && legend < b;
}

describe('legendInPlot', () => {
  it('圖例在 plot 裡面', () => {
    const src = '<div class="x__plot" :style="s"><div><p class="x__legend"></p></div></div>';
    expect(legendInPlot(src, 'x')).toBe(true);
  });
  it('圖例在 plot 外面（前或後）', () => {
    expect(legendInPlot('<p class="x__legend"></p><div class="x__plot"><div></div></div>', 'x')).toBe(false);
    expect(legendInPlot('<div class="x__plot"><div></div></div><p class="x__legend"></p>', 'x')).toBe(false);
  });
});

describe('#133 動態圖表的圖例不跟著長條平移', () => {
  const cases = [
    ['app/components/02.no-trapped/NoTrappedFireChart.vue', 'no-trapped-fire-chart'],
    ['app/components/03.violation/ViolationFireChart.vue', 'violation-fire-chart'],
  ] as const;
  for (const [file, block] of cases) {
    it(file, () => {
      const src = readFileSync(resolve(__dirname, '..', file), 'utf8');
      expect(legendInPlot(src, block)).toBe(false);
    });
  }
});
