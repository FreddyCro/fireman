// 03 工廠、倉庫火災件數 pc 動畫（模擬稿）：點數跟稿上的數字一致、時間軸頭尾正確
import { describe, expect, it } from 'vitest';
import {
  countsAt,
  dotAt,
  FACTORY,
  PERIODS,
  SERIES,
  shownAt,
  stateAt,
  WAREHOUSE,
  YEARS,
} from '../app/utils/03.violation/fireChart';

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

  it('點陣由下而上排：第 0 顆在左下，下一列在上面', () => {
    const a = dotAt(0, 'factory');
    const b = dotAt(1, 'factory');
    const c = dotAt(50, 'factory');
    expect(b.x).toBeGreaterThan(a.x);
    expect(b.y).toBe(a.y);
    expect(c.x).toBe(a.x);
    expect(c.y).toBeLessThan(a.y);
  });

  it('→ 3 收到各剩一顆，放大在全部收完之後才開始', () => {
    for (let p = 0; p <= 1; p += 0.001) {
      const s = stateAt(p);
      for (const id of SERIES) expect(shownAt(id, s)).toBeGreaterThanOrEqual(1);
      if (s.collapse < 1) expect(s.enlarge, `p=${p}`).toBe(0);
    }
    for (const id of SERIES) expect(shownAt(id, stateAt(1))).toBe(1);
  });

  it('時間軸頭尾：起點是設計稿 1，終點長條全長出來', () => {
    expect(stateAt(0)).toMatchObject({ grow: 0, collapse: 0, align: 0, bars: 0, compareOpacity: 1 });
    expect(stateAt(1)).toMatchObject({ grow: 1, collapse: 1, align: 1, bars: YEARS.length, chartOpacity: 1 });
  });
});
