// 設計師回饋（12/24）：03 工廠、倉庫圖表，中文 pc 標題在點陣階段置中，變成長條圖時移到靠左；其他版面照舊靠左
import { describe, expect, it } from 'vitest';
import { labelX, LAYOUTS_BY_LANG, phase, snapReduced, stateAt, titleShift } from '../app/utils/03.violation/fireChart';

const pc = LAYOUTS_BY_LANG.zh.pc;

/** 把 titleShift 的 calc 換算成標題左緣（設計 px），w 是標題文字寬 */
const leftAt = (p: number, w: number) => {
  const m = titleShift(pc, stateAt(p).titleMove)!.match(/^translateX\(calc\(([\d.e-]+)px - ([\d.e-]+)%\)\)$/)!;
  return pc.title.x + Number(m[1]) - (Number(m[2]) / 100) * w;
};
const STEPS = Array.from({ length: 1001 }, (_, i) => i / 1000);

describe('violation 圖表標題（中文 pc）', () => {
  it.each([380, 424.81, 480])('點陣階段：標題寬 %f 時，中線＝年份中線＝兩組點陣的共同中線', (w) => {
    const mid = (labelX(pc, 'factory') + labelX(pc, 'warehouse')) / 2;
    expect(mid).toBeCloseTo(pc.frame.w / 2, 5);
    for (const p of STEPS.filter((s) => phase(s, 'align') === 0)) expect(leftAt(p, w) + w / 2).toBeCloseTo(mid, 5);
  });

  it('長條階段：靠左，貼齊圖例與座標軸左緣', () => {
    for (const p of STEPS.filter((s) => phase(s, 'align') === 1)) expect(leftAt(p, 424.81)).toBeCloseTo(pc.chart.x, 5);
  });

  it('轉場：跟標題上移同一個進度，只往左、不回頭', () => {
    const w = 424.81;
    const start = leftAt(0, w);
    let prev = start;
    for (const p of STEPS) {
      const x = leftAt(p, w);
      expect(x).toBeLessThanOrEqual(prev + 1e-9);
      expect((start - x) / (start - pc.title.x)).toBeCloseTo(stateAt(p).titleMove, 6);
      prev = x;
    }
  });

  it('減少動態：只停在置中或靠左', () => {
    for (const p of STEPS) expect([0, 1]).toContain(stateAt(snapReduced(p)).titleMove);
  });

  it('英文、pad、mob 不位移', () => {
    const others = [LAYOUTS_BY_LANG.zh.pad, LAYOUTS_BY_LANG.zh.mob, ...Object.values(LAYOUTS_BY_LANG.en)];
    for (const L of others) for (const m of [0, 0.5, 1]) expect(titleShift(L, m)).toBeUndefined();
  });
});
