// 03 工廠、倉庫火災件數捲動動畫：點數跟稿上的數字一致、點陣排法照稿、時間軸頭尾正確、mob 平移量照稿
import { describe, expect, it } from 'vitest';
import {
  chartPan,
  countsAt,
  DOT,
  dotAt,
  FACTORY,
  GROUP_W,
  LAYOUTS,
  PERIODS,
  SERIES,
  shownAt,
  stateAt,
  WAREHOUSE,
  YEARS,
} from '../app/utils/03.violation/fireChart';

const { pc, pad, mob } = LAYOUTS;

describe('violation fireChart', () => {
  it('逐年資料 2004–2025 共 22 年；倉庫兩個十年加總等於稿上的 1193、3056', () => {
    expect(FACTORY).toHaveLength(YEARS.length);
    expect(WAREHOUSE).toHaveLength(YEARS.length);
    expect(WAREHOUSE.slice(0, 11).reduce((a, b) => a + b)).toBe(PERIODS[0].warehouse);
    expect(WAREHOUSE.slice(11).reduce((a, b) => a + b)).toBe(PERIODS[1].warehouse);
  });

  it('點數：設計稿 1 是前 10 年、設計稿 2 是近 10 年', () => {
    expect(countsAt(0)).toEqual({ ...PERIODS[0] });
    expect(countsAt(1)).toEqual({ ...PERIODS[1] });
  });

  it('點陣照稿：一組寬 150，第 0 顆貼左下角', () => {
    expect(GROUP_W).toBeCloseTo(150, 0);
    const a = dotAt(pc, 0, 'factory');
    expect(a.x).toBe(pc.groupX.factory);
    expect(a.y + DOT.size).toBeCloseTo(pc.dotsBottom, 5);
  });

  it('塊內逐欄由下而上、由左往右；滿 500 顆才往上疊下一塊', () => {
    const a = dotAt(pc, 0, 'factory');
    const up = dotAt(pc, 1, 'factory');
    const right = dotAt(pc, 10, 'factory');
    const nextBlock = dotAt(pc, 500, 'factory');
    expect(up.x).toBe(a.x);
    expect(up.y).toBeLessThan(a.y);
    expect(right.x).toBeGreaterThan(a.x);
    expect(right.y).toBe(a.y);
    expect(nextBlock.x).toBe(a.x);
    expect(a.y - nextBlock.y).toBeCloseTo(DOT.blockRows * DOT.pitchY, 5);
  });

  it('兩組點陣在各斷點的 frame 裡水平置中', () => {
    for (const L of [pc, pad, mob]) {
      const left = L.groupX.factory;
      const right = L.groupX.warehouse + GROUP_W;
      expect((left + right) / 2).toBeCloseTo(L.frame.w / 2, 0);
    }
  });

  it('→ 3 收到各剩一顆，放大在全部收完之後才開始', () => {
    for (let p = 0; p <= 1; p += 0.001) {
      const s = stateAt(p);
      for (const id of SERIES) expect(shownAt(id, s)).toBeGreaterThanOrEqual(1);
      if (s.collapse < 1) expect(s.enlarge, `p=${p}`).toBe(0);
    }
    for (const id of SERIES) expect(shownAt(id, stateAt(1))).toBe(1);
  });

  it('時間軸頭尾：起點是設計稿 1，終點長條全長出來、標題移到圖表上方', () => {
    expect(stateAt(0)).toMatchObject({ grow: 0, collapse: 0, align: 0, bars: 0, compareOpacity: 1, titleMove: 0 });
    expect(stateAt(1)).toMatchObject({
      grow: 1,
      collapse: 1,
      align: 1,
      bars: YEARS.length,
      chartOpacity: 1,
      titleMove: 1,
    });
  });

  it('pc、pad 長條圖放得下不平移；mob 長滿時平移 258（稿 6），過程單調不倒退', () => {
    for (let b = 0; b <= YEARS.length; b += 0.1) {
      expect(chartPan(pc, b)).toBe(0);
      expect(chartPan(pad, b)).toBe(0);
    }
    expect(chartPan(mob, 0)).toBe(0);
    expect(chartPan(mob, YEARS.length)).toBeCloseTo(258, 0);
    let prev = 0;
    for (let b = 0; b <= YEARS.length; b += 0.1) {
      const v = chartPan(mob, b);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });
});
