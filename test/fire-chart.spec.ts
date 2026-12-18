// 02 重大火災 vs 殉職 pc 動畫：點數要和設計稿的數字一致
import { describe, expect, it } from 'vitest';
import {
  barX,
  buildFireDots,
  CHART,
  chartPan,
  DEATHS,
  dotRectBox,
  fireFieldGeometry,
  FIRES,
  LAYOUTS,
  PERIODS,
  stateAt,
  visibleDotRects,
  YEARS,
} from '../app/utils/02.no-trapped/fireChart';
import type { DotRect, FireDots } from '../app/utils/02.no-trapped/fireChart';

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

// pad、mob 捲動卡頓：點陣改成「整片畫進離屏 canvas，每格 clip 幾個矩形貼上」。
// 這裡驗證矩形範圍跟原本逐顆判斷的規則完全一樣（一顆一火災，不合併點）。
describe('fireChart 點陣快取：看得到的點用矩形表示', () => {
  const dots = buildFireDots();
  const n = dots.x.length;
  /** 原本 drawFireChart 逐顆的規則：true = 不畫 */
  const hidden = (d: FireDots, i: number, removed: number, collapsed: number) => {
    const sr = d.shrinkRank[i]!;
    return sr >= 0 ? sr < removed : d.collapseRank[i]! < collapsed;
  };
  // 每顆點在第幾塊、第幾列、第幾欄
  const blockOf = new Int32Array(n);
  const rowOf = new Int32Array(n);
  const colOf = new Int32Array(n);
  dots.blocks.forEach((b, bi) => {
    for (let k = 0; k < b.count; k++) {
      blockOf[b.start + k] = bi;
      rowOf[b.start + k] = Math.floor(k / 50);
      colOf[b.start + k] = k % 50;
    }
  });
  const inside = (rects: DotRect[], i: number) =>
    rects.some((r) => r.block === blockOf[i] && rowOf[i]! >= r.r0 && rowOf[i]! < r.r1 && colOf[i]! >= r.c0 && colOf[i]! < r.c1);

  /** 要驗的 (removed, collapsed)：整段時間軸實際會出現的值、全範圍等距取樣、塊與列的交界前後 */
  const samples = (() => {
    const set = new Set<string>();
    const add = (removed: number, collapsed: number) => set.add(`${removed},${collapsed}`);
    for (let p = 0; p <= 1; p += 0.0005) {
      const s = stateAt(p);
      add(Math.round(dots.removed * s.shrink), Math.round((dots.survivors - 1) * s.collapse));
    }
    for (let v = 0; v <= dots.removed; v += 37) add(v, 0);
    for (let v = 0; v < dots.survivors; v += 37) add(dots.removed, v);
    for (const b of dots.blocks) {
      for (const d of [-51, -50, -49, -1, 0, 1, 49, 50, 51]) {
        add(Math.min(Math.max(b.shrinkStart + d, 0), dots.removed), 0);
        add(Math.min(Math.max(b.shrinkStart + b.count - b.keep + d, 0), dots.removed), 0);
      }
    }
    for (const v of [0, 1, 49, 50, 51, 99, 100, 101, 9999, 10000, 10001, dots.survivors - 2, dots.survivors - 1]) add(dots.removed, v);
    // 時間軸上不會同時發生（shrink 跑完才 collapse），一般情況也要對
    for (const r of [0, 777, 5000, 12345]) for (const c of [1, 120, 4321, 9000]) add(r, c);
    return [...set].map((s) => s.split(',').map(Number) as [number, number]);
  })();

  it('每個 (removed, collapsed) 下，矩形剛好框住看得到的點、不含任何消失的點與另外畫的 dots.keep', () => {
    let maxRects = 0;
    const bad: string[] = [];
    for (const [removed, collapsed] of samples) {
      const rects = visibleDotRects(dots, removed, collapsed);
      maxRects = Math.max(maxRects, rects.length);
      if (inside(rects, dots.keep)) bad.push(`removed=${removed} collapsed=${collapsed} keep`);
      for (let i = 0; i < n; i++) {
        if (i === dots.keep) continue;
        if (hidden(dots, i, removed, collapsed) === inside(rects, i)) {
          bad.push(`removed=${removed} collapsed=${collapsed} i=${i}`);
          break;
        }
      }
    }
    expect(bad).toEqual([]);
    expect(samples.length).toBeGreaterThan(1000);
    // 每塊最多兩段區間（左上那塊扣掉 dots.keep 再多一段）、每段最多三個矩形；實際時間軸上最多 11 個，遠少於逐顆的 3.5 萬個
    expect(maxRects).toBeLessThanOrEqual(dots.blocks.length * 6);
  });

  it('消失順序：1 → 2 塊內由 k 大往 k 小連號；→ 3 塊內由下而上、每列由右而左遞增', () => {
    let bad = 0;
    for (const b of dots.blocks) {
      for (let k = b.keep; k < b.count; k++) if (dots.shrinkRank[b.start + k] !== b.shrinkStart + (b.count - 1 - k)) bad++;
      for (let k = 0; k < b.keep; k++) if (dots.shrinkRank[b.start + k] !== -1) bad++;
      for (let j = 1; j < b.collapseRanks.length; j++) if (b.collapseRanks[j]! <= b.collapseRanks[j - 1]!) bad++;
    }
    expect(bad).toBe(0);
  });

  // 裝置像素：舞台縮放 × dpr（dpr 上限 2；mob 375 寬約 0.906）
  const pixelScales = [2, 1, 1.5, 2 * 0.906, 0.906, 0.75, 0.5];
  const pixelSamples = samples.filter((_, j) => j % Math.ceil(samples.length / 14) === 0).concat([[0, 0], [dots.removed, 0], [dots.removed, dots.survivors - 1]]);

  it.each(['pc', 'pad', 'mob'] as const)('%s：貼上的像素跟逐顆畫的像素一樣（離屏 canvas 座標）', (id) => {
    const L = LAYOUTS[id];
    for (const K of pixelScales) {
      const g = fireFieldGeometry(L, dots, 1 / K);
      const { w, h, n: size } = g;
      const all = new Uint8Array(w * h);
      const fill = (buf: Uint8Array, x: number, y: number, bw: number, bh: number) => {
        for (let yy = y; yy < y + bh; yy++) buf.fill(1, yy * w + x, yy * w + x + bw);
      };
      for (let i = 0; i < n; i++) if (i !== dots.keep) fill(all, g.dx[i]!, g.dy[i]!, size, size);
      // 點與點不重疊時（實際的縮放），逐顆檢查：看得到的點整顆在矩形內、消失的點完全碰不到矩形
      let overlap = false;
      for (let i = 1; i < n && !overlap; i++) {
        if (blockOf[i] === blockOf[i - 1] && colOf[i]! > 0 && g.dx[i]! - g.dx[i - 1]! < size) overlap = true;
        if (blockOf[i] === blockOf[i - 50] && rowOf[i]! > 0 && g.dy[i - 50]! - g.dy[i]! < size) overlap = true;
      }
      const bad: string[] = [];
      for (const [removed, collapsed] of pixelSamples) {
        const rects = visibleDotRects(dots, removed, collapsed);
        const boxes = rects.map((r) => dotRectBox(g, dots, r));
        const vis = new Uint8Array(w * h);
        const cover = new Uint8Array(w * h);
        for (const b of boxes) fill(cover, b.x, b.y, b.w, b.h);
        for (let i = 0; i < n; i++) {
          if (i === dots.keep) continue;
          if (!hidden(dots, i, removed, collapsed)) fill(vis, g.dx[i]!, g.dy[i]!, size, size);
          else if (!overlap) {
            const [x, y] = [g.dx[i]!, g.dy[i]!];
            if (boxes.some((b) => x < b.x + b.w && x + size > b.x && y < b.y + b.h && y + size > b.y))
              bad.push(`K=${K} removed=${removed} collapsed=${collapsed} hidden i=${i}`);
          }
        }
        let diff = 0;
        for (let p = 0; p < w * h; p++) if ((all[p]! & cover[p]!) !== vis[p]!) diff++;
        if (diff) bad.push(`K=${K} removed=${removed} collapsed=${collapsed} 差 ${diff} px`);
      }
      expect(bad, id).toEqual([]);
      if (K >= 1) expect(overlap, `${id} K=${K}`).toBe(false);
    }
  });
});
