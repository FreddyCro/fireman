// 02 重大火災 vs 殉職 pc 動畫：點數要和設計稿的數字一致
import { describe, expect, it } from 'vitest';
import { barX, buildFireDots, CHART, chartPan, DEATHS, FIRES, LAYOUTS, PERIODS, stateAt, YEARS } from '../app/utils/02.no-trapped/fireChart';

describe('fireChart', () => {
  const dots = buildFireDots();

  it('火災點：設計稿 1 有 35085 顆，減到設計稿 2 剩 14234 顆', () => {
    expect(dots.x.length).toBe(PERIODS[0].fires);
    expect(dots.removed).toBe(PERIODS[0].fires - PERIODS[1].fires);
    expect(dots.survivors).toBe(PERIODS[1].fires);
  });

  it('消失順序不重複、留到最後的那顆不會消失', () => {
    const shrink = [...dots.shrinkRank].filter((r) => r >= 0);
    expect(new Set(shrink).size).toBe(dots.removed);
    expect(dots.shrinkRank[dots.keep]).toBe(-1);
    expect(dots.collapseRank[dots.keep]).toBe(-1);
  });

  it('留到最後的那顆在剩下的點裡最左上', () => {
    let minY = Infinity;
    for (let i = 0; i < dots.x.length; i++) if (dots.shrinkRank[i]! < 0) minY = Math.min(minY, dots.y[i]!);
    expect(dots.y[dots.keep]).toBe(minY);
  });

  // 設計師回饋：火災點「排列狀」減少（跟殉職圓點一樣），不要隨機；收完左上那顆才放大
  it('→ 3 依序消失：由下而上一列一列、每列由右而左，最後剩左上那一顆', () => {
    const order: number[] = [];
    for (let i = 0; i < dots.x.length; i++) if (dots.collapseRank[i]! >= 0) order[dots.collapseRank[i]!] = i;
    expect(order).toHaveLength(dots.survivors - 1);
    for (let r = 1; r < order.length; r++) {
      const [a, b] = [order[r - 1]!, order[r]!];
      const dy = dots.y[a]! - dots.y[b]!;
      expect(dy > 0 || (dy === 0 && dots.x[a]! > dots.x[b]!), `rank ${r}`).toBe(true);
    }
    const last = order.at(-1)!;
    expect(dots.y[last]).toBe(dots.y[dots.keep]);
    expect(dots.x[last]).toBeGreaterThan(dots.x[dots.keep]!);
  });

  it('白點放大在其他點全部消失之後才開始', () => {
    for (let p = 0; p <= 1; p += 0.001) {
      const s = stateAt(p);
      if (s.collapse < 1) expect(s.enlarge, `p=${p}`).toBe(0);
    }
  });

  it('逐年資料：年份 23 根長條、折線 22 點；2015–2025 火災加總等於設計稿 2', () => {
    expect(DEATHS).toHaveLength(YEARS.length);
    expect(FIRES).toHaveLength(YEARS.length - 1);
    expect(FIRES.slice(11).reduce((a, b) => a + b)).toBe(PERIODS[1].fires);
    expect(DEATHS.slice(0, 11).reduce((a, b) => a + b)).toBe(PERIODS[0].deaths);
  });

  it('時間軸頭尾：起點是設計稿 1，終點圖表全長出來', () => {
    expect(stateAt(0)).toMatchObject({ shrink: 0, collapse: 0, align: 0, grow: 0, compareOpacity: 1 });
    expect(stateAt(1)).toMatchObject({ shrink: 1, collapse: 1, align: 1, grow: YEARS.length, chartOpacity: 1 });
  });

  // 設計師回饋：圖表原地淡入再接綁捲動的動態；結尾置中原地淡出，再接下一段文字
  it('舞台頭尾原地淡入、淡出：起點與終點透明，淡入完才開始動', () => {
    expect(stateAt(0).stageOpacity).toBe(0);
    expect(stateAt(1).stageOpacity).toBe(0);
    let firstOpaque = 0;
    while (stateAt(firstOpaque).stageOpacity < 1) firstOpaque += 0.001;
    expect(stateAt(firstOpaque).shrink).toBe(0);
    expect(stateAt(0.5).stageOpacity).toBe(1);
  });
});

// pad、mob 沒有稿，照 03 的規則延伸（2026-12-08）
describe('fireChart LAYOUTS', () => {
  const dots = buildFireDots();
  /** 某一幕點陣（火災＋殉職）在 layout 的左右範圍 */
  const extent = (id: keyof typeof LAYOUTS, scene: 0 | 1) => {
    const L = LAYOUTS[id];
    const c = L.compare[scene];
    let maxX = 0;
    for (let i = 0; i < dots.x.length; i++) if (scene === 0 || dots.shrinkRank[i]! < 0) maxX = Math.max(maxX, dots.x[i]!);
    return { left: c.fireX, fireRight: c.fireX + maxX * L.dots.scale, deathRight: c.deathX + (25 + 140) * L.dots.scale };
  };

  it.each(['pc', 'pad', 'mob'] as const)('%s：兩幕的點陣都在 frame 內、火災組與殉職組不重疊', (id) => {
    const L = LAYOUTS[id];
    for (const scene of [0, 1] as const) {
      const e = extent(id, scene);
      expect(e.left).toBeGreaterThanOrEqual(0);
      expect(e.deathRight).toBeLessThanOrEqual(L.frame.w);
      expect(e.fireRight).toBeLessThan(L.compare[scene].deathX + 25 * L.dots.scale);
    }
  });

  it('mob 點陣在內文欄（26–388）內', () => {
    const e = extent('mob', 0);
    expect(e.left).toBeGreaterThanOrEqual(25);
    expect(e.deathRight).toBeLessThanOrEqual(389);
  });

  it('pc、pad 圖表放得下，不平移', () => {
    expect(chartPan(LAYOUTS.pc, YEARS.length)).toBe(0);
    expect(chartPan(LAYOUTS.pad, YEARS.length)).toBe(0);
  });

  it('mob 長條長滿時圖表右緣貼齊內文欄右緣，之前不超過', () => {
    const L = LAYOUTS.mob;
    const end = chartPan(L, YEARS.length);
    // 圖表右緣（含右軸）貼齊內文欄右緣
    expect(L.chart.x + CHART.w - end).toBeCloseTo(L.frame.w - L.chart.x);
    expect(chartPan(L, 1)).toBe(0);
    for (let g = 1; g <= YEARS.length; g += 0.5) {
      const front = L.chart.x + barX(0) + CHART.barW + (Math.min(g, YEARS.length) - 1) * CHART.barPitch - chartPan(L, g);
      expect(front).toBeLessThanOrEqual(L.frame.w - L.chart.x + 0.001);
    }
  });
});
