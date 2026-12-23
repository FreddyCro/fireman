// 04 各國消防員服務比：圓點版面（chartDots.ts）
import { describe, expect, it } from 'vitest';
import { barCount, buildLayout, chartCounts, comparePhase, DOT_GROUP, dotAt, ease, easeOut, introPhase } from '../app/utils/04.manpower/chartDots';
import { SCROLL_TIMING } from '../app/utils/scroll-timing';
import { COUNTRIES } from '../app/utils/04.manpower/staffing';

const layout = buildLayout({ w: 720, h: 720, wide: true, titleBottom: 90, introX: 360, introY: 400 });

/** stage 3 看得見的點，依長條（x 中心）分組 */
function visibleBars() {
  const s = layout.stages[3]!;
  const dots: { x: number; y: number }[] = [];
  for (let k = 0; k < layout.n; k++) if (s.r[k]! > 0.2 && s.a[k]! > 0.02) dots.push({ x: s.x[k]!, y: s.y[k]! });
  // 五國長條由左到右，用標籤中心 x 歸屬（每條寬遠小於間距）
  return COUNTRIES.map((c) => {
    const cx = layout.labelX[c.id][3]!;
    return { id: c.id, dots: dots.filter((d) => Math.abs(d.x - cx) < 40) };
  });
}

describe('barCount（長條四捨五入到整列）', () => {
  it.each([
    [724, 720],
    [766, 770],
    [926, 930],
    [933, 930],
    [1280, 1280],
  ])('%i → %i', (n, bar) => {
    expect(barCount(n)).toBe(bar);
  });
});

// #131：每一排都要填滿，餘數只在最上面那排，而且跟 02、03 一樣靠左（原本靠右）
describe('stage 1、2 方塊的餘數排', () => {
  /** stage 的看得見的點，依 y 分排（由下往上） */
  const rowsAt = (stage: number, pick: (x: number) => boolean) => {
    const s = layout.stages[stage]!;
    const rows = new Map<number, number[]>();
    for (let k = 0; k < layout.n; k++) {
      if (s.r[k]! <= 0.2 || s.a[k]! <= 0.02 || !pick(s.x[k]!)) continue;
      const key = Math.round(s.y[k]! * 100);
      rows.set(key, [...(rows.get(key) ?? []), s.x[k]!]);
    }
    return [...rows.entries()].sort((a, b) => b[0] - a[0]).map(([, xs]) => xs);
  };

  it('stage 1 日本 724 顆：每排 30 顆，最上面那排 4 顆靠左', () => {
    const rows = rowsAt(1, () => true);
    // stage 1 台灣白底疊在日本同一位置，同一格有兩顆，去重
    const uniq = rows.map((xs) => [...new Set(xs.map((x) => Math.round(x * 100)))]);
    uniq.slice(0, -1).forEach((xs) => expect(xs).toHaveLength(30));
    const top = uniq.at(-1)!;
    expect(top).toHaveLength(724 % 30);
    expect(Math.min(...top)).toBe(Math.min(...uniq[0]!));
  });

  it('stage 2 台灣 1280 顆：每排 30 顆，最上面那排 20 顆靠左', () => {
    const tw = layout.labelX.tw[2]!;
    const rows = rowsAt(2, (x) => Math.abs(x - tw) < 200 && x > (layout.labelX.jp[2]! + tw) / 2);
    rows.slice(0, -1).forEach((xs) => expect(xs).toHaveLength(30));
    const top = rows.at(-1)!;
    expect(top).toHaveLength(1280 % 30);
    expect(Math.min(...top)).toBeCloseTo(Math.min(...rows[0]!), 5);
  });
});

describe('stage 3 五國長條', () => {
  const bars = visibleBars();

  it.each(bars)('$id 的長條點數＝四捨五入後的整列', ({ id, dots }) => {
    const c = COUNTRIES.find((x) => x.id === id)!;
    expect(dots).toHaveLength(barCount(c.perFirefighter));
  });

  it.each(bars)('$id 的長條是矩形：每一列都是 10 點', ({ dots }) => {
    const rows = new Map<number, number>();
    for (const d of dots) rows.set(Math.round(d.y * 10), (rows.get(Math.round(d.y * 10)) ?? 0) + 1);
    for (const count of rows.values()) expect(count).toBe(10);
  });

  it('stage 1、2 的點數不變，補點只在 stage 3 出現', () => {
    const visible = (stage: number) => {
      const s = layout.stages[stage]!;
      let n = 0;
      for (let k = 0; k < layout.n; k++) if (s.r[k]! > 0.2 && s.a[k]! > 0.02) n++;
      return n;
    };
    // stage 1：日本 724，台灣的 724 顆白底疊在同一位置（stage 2 才滑開）
    expect(visible(1)).toBe(724 * 2);
    // stage 2：日本 724 + 台灣 1280
    expect(visible(2)).toBe(724 + 1280);
  });
});

// 1223 設計回饋：stage 0 → 1 拆兩段——大白點先移到日本方塊左下第一格並縮成一般格點，
// 到位後其他點（日本 723 顆＋台灣白底 724 顆）才從那一格展開、長出來（跑道長度不變）
describe('stage 0 → 1：大白點先到角落，其他點才長出來', () => {
  const SPLIT = SCROLL_TIMING.manpower.chartIntroSplit;
  const d = { x: 0, y: 0, r: 0, a: 0, c: 0 };
  const s1 = layout.stages[1]!;
  const big = layout.big;
  /** stage 1 看得見、且不是大白點的點（日本其餘＋台灣白底） */
  const small: number[] = [];
  for (let k = 0; k < layout.n; k++) if (k !== big && s1.r[k]! > 0.2 && s1.a[k]! > 0.02) small.push(k);

  it('大白點是日本方塊左下第一格', () => {
    const xs = small.map((k) => s1.x[k]!);
    const ys = small.map((k) => s1.y[k]!);
    expect(s1.x[big]).toBeCloseTo(Math.min(...xs), 5);
    expect(s1.y[big]).toBeCloseTo(Math.max(...ys), 5);
    expect(small).toHaveLength(724 * 2 - 1);
  });

  it('pos = SPLIT：大白點已在角落、半徑等於格點，其他點全部透明', () => {
    dotAt(layout, SPLIT, big, d);
    expect(d.x).toBeCloseTo(s1.x[big]!, 5);
    expect(d.y).toBeCloseTo(s1.y[big]!, 5);
    expect(d.r).toBeCloseTo(s1.r[big]!, 5);
    for (const k of small) {
      dotAt(layout, SPLIT, k, d);
      expect(d.a).toBe(0);
    }
  });

  it.each([0.05, 0.2, 0.3, 0.44])('pos = %f（第一段）：其他點都看不見', (pos) => {
    for (const k of small) {
      dotAt(layout, pos, k, d);
      expect(d.r < 0.2 || d.a < 0.02).toBe(true);
    }
  });

  it('第二段：其他點從角落那一格往自己的格子展開', () => {
    const cx = s1.x[big]!;
    const cy = s1.y[big]!;
    for (const k of small) {
      dotAt(layout, SPLIT + (1 - SPLIT) * 0.5, k, d);
      const full = Math.hypot(s1.x[k]! - cx, s1.y[k]! - cy);
      const now = Math.hypot(d.x - cx, d.y - cy);
      expect(now).toBeLessThan(full + 1e-6);
      expect(d.a).toBeGreaterThan(0);
    }
  });

  it('pos = 1：所有點等於 stage 1（與原本相同的終點）', () => {
    for (let k = 0; k < layout.n; k++) {
      dotAt(layout, 1, k, d);
      expect([d.x, d.y, d.r, d.a, d.c]).toEqual([s1.x[k], s1.y[k], s1.r[k], s1.a[k], s1.c[k]]);
    }
  });

  it('第二段一開始就看得到小點在長（緩出曲線，不會先停一段）', () => {
    const pos = SPLIT + (1 - SPLIT) * 0.1;
    let shown = 0;
    for (const k of small) {
      dotAt(layout, pos, k, d);
      if (d.r > 0.2 && d.a > 0.02) shown++;
    }
    expect(shown).toBe(small.length);
    expect(easeOut(0.1)).toBeGreaterThan(0.25);
  });

  it('introPhase：第一段 travel 0→1、grow 停在 0；第二段 grow 0→1；之後都是 1', () => {
    expect(introPhase(0)).toEqual({ travel: 0, grow: 0 });
    expect(introPhase(SPLIT / 2)).toEqual({ travel: 0.5, grow: 0 });
    expect(introPhase(SPLIT)).toEqual({ travel: 1, grow: 0 });
    expect(introPhase(SPLIT + (1 - SPLIT) / 2).grow).toBeCloseTo(0.5);
    expect(introPhase(1)).toEqual({ travel: 1, grow: 1 });
    expect(introPhase(2.4)).toEqual({ travel: 1, grow: 1 });
  });
});

// 1223 設計回饋：stage 1 → 2 也拆兩段——日本方塊、台灣白底先滑到位，橘點才從上方 40px 淡入落下
describe('stage 1 → 2：台灣白底先到位，橘點才出現', () => {
  const S = SCROLL_TIMING.manpower.chartCompareSplit;
  const d = { x: 0, y: 0, r: 0, a: 0, c: 0 };
  const s1 = layout.stages[1]!;
  const s2 = layout.stages[2]!;
  const orange: number[] = [];
  const slide: number[] = []; // stage 2 看得見的白點（日本＋台灣白底）
  for (let k = 0; k < layout.n; k++) {
    if (layout.group[k] === DOT_GROUP.orange) orange.push(k);
    else if (s2.a[k]! > 0.02 && s2.r[k]! > 0.2) slide.push(k);
  }

  it('分組：橘點 556 顆，白點 724 × 2', () => {
    expect(orange).toHaveLength(1280 - 724);
    expect(slide).toHaveLength(724 * 2);
    for (const k of orange) expect(s2.c[k]).toBe(1);
  });

  it('pos = 1 + S：日本與台灣白底已在 stage 2 位置，橘點全部透明', () => {
    for (const k of slide) {
      dotAt(layout, 1 + S, k, d);
      expect(d.x).toBeCloseTo(s2.x[k]!, 4);
      expect(d.y).toBeCloseTo(s2.y[k]!, 4);
    }
    for (const k of orange) {
      dotAt(layout, 1 + S, k, d);
      expect(d.a).toBe(0);
    }
  });

  it.each([1.05, 1.2, 1.3, 1.44])('pos = %f（第一段）：橘點都看不見', (pos) => {
    for (const k of orange) {
      dotAt(layout, pos, k, d);
      expect(d.r < 0.2 || d.a < 0.02).toBe(true);
    }
  });

  it('第二段一開始橘點就看得見（緩出曲線）', () => {
    for (const k of orange) {
      dotAt(layout, 1 + S + (1 - S) * 0.1, k, d);
      expect(d.a).toBeGreaterThan(0.2);
      expect(d.y).toBeLessThan(s2.y[k]!);
    }
  });

  it('pos = 2：所有點等於 stage 2（終點不變）', () => {
    for (let k = 0; k < layout.n; k++) {
      dotAt(layout, 2, k, d);
      expect([d.x, d.y, d.r, d.a, d.c]).toEqual([s2.x[k], s2.y[k], s2.r[k], s2.a[k], s2.c[k]]);
    }
  });

  it('stage 2 → 3 不受影響：所有點共用同一個 easeInOut 進度', () => {
    const s3 = layout.stages[3]!;
    const e = ease(0.3);
    for (const k of [0, layout.big, 800, orange[0]!, 2000, 4000]) {
      dotAt(layout, 2.3, k, d);
      expect(d.x).toBeCloseTo(s2.x[k]! + (s3.x[k]! - s2.x[k]!) * e, 4);
      expect(d.y).toBeCloseTo(s2.y[k]! + (s3.y[k]! - s2.y[k]!) * e, 4);
    }
  });

  it('stage 1 → 2 第一段：白點用 easeInOut 滑動', () => {
    const k = slide.at(-1)!;
    dotAt(layout, 1 + S * 0.3, k, d);
    expect(d.x).toBeCloseTo(s1.x[k]! + (s2.x[k]! - s1.x[k]!) * ease(0.3), 4);
  });

  it('comparePhase：第一段 slide 0→1、fall 停在 0；第二段 fall 0→1', () => {
    expect(comparePhase(0.5)).toEqual({ slide: 0, fall: 0 });
    expect(comparePhase(1)).toEqual({ slide: 0, fall: 0 });
    expect(comparePhase(1 + S / 2).slide).toBeCloseTo(0.5);
    expect(comparePhase(1 + S)).toEqual({ slide: 1, fall: 0 });
    expect(comparePhase(1 + S + (1 - S) / 2).fall).toBeCloseTo(0.5);
    expect(comparePhase(2)).toEqual({ slide: 1, fall: 1 });
    expect(comparePhase(2.6)).toEqual({ slide: 1, fall: 1 });
  });
});

describe('chartCounts（大數字跳動）', () => {
  const SPLIT = SCROLL_TIMING.manpower.chartIntroSplit;
  const S = SCROLL_TIMING.manpower.chartCompareSplit;
  it('日本：大白點移動時停在 1，小點長出來才跳，第二段一開始就在動', () => {
    expect(chartCounts(0).jp).toBe(1);
    expect(chartCounts(SPLIT * 0.9).jp).toBe(1);
    expect(chartCounts(SPLIT).jp).toBe(1);
    expect(chartCounts(SPLIT + (1 - SPLIT) * 0.1).jp).toBeGreaterThan(1 + 723 * 0.2);
    expect(chartCounts(1).jp).toBe(724);
    expect(chartCounts(2.5).jp).toBe(724);
  });
  it('台灣：白底滑動時停在 724，橘點出現才跳到 1280', () => {
    expect(chartCounts(0.5).tw).toBe(724);
    expect(chartCounts(1).tw).toBe(724);
    expect(chartCounts(1 + S * 0.5).tw).toBe(724);
    expect(chartCounts(1 + S).tw).toBe(724);
    expect(chartCounts(1 + S + (1 - S) * 0.1).tw).toBeGreaterThan(724 + 556 * 0.2);
    expect(chartCounts(2).tw).toBe(1280);
    expect(chartCounts(2.7).tw).toBe(1280);
  });
});

// #131（1223 設計回饋）：「元素沒有上下左右都等距、有摩爾紋」。點距換成裝置像素不是整數時（dpr 1.5：7px → 10.5），
// 圓點的反鋸齒一顆偏左一顆偏右，間距看起來 10、11px 交錯。點距改成裝置像素的整數倍（傳入 dpr）。
describe('點距是裝置像素的整數倍，同一方塊、同一長條的點上下左右等距', () => {
  const geoms = [
    { w: 720, h: 720, wide: true, titleBottom: 90, introX: 360, introY: 400 },
    { w: 375, h: 600, wide: false, titleBottom: 80, introX: 187, introY: 300 },
    { w: 360, h: 560, wide: false, titleBottom: 110, introX: 180, introY: 280 },
  ];
  /** 某 stage 看得見的點，取某範圍內的 x、y（四捨五入到 1/1000 裝置像素）後的相鄰間距 */
  const steps = (L: ReturnType<typeof buildLayout>, stage: number, dpr: number, pick: (x: number) => boolean) => {
    const s = L.stages[stage]!;
    const xs = new Set<number>();
    const ys = new Set<number>();
    for (let k = 0; k < L.n; k++) {
      if (s.r[k]! <= 0.2 || s.a[k]! <= 0.02 || !pick(s.x[k]!)) continue;
      xs.add(Math.round(s.x[k]! * dpr * 1000));
      ys.add(Math.round(s.y[k]! * dpr * 1000));
    }
    const diff = (set: Set<number>) => {
      const v = [...set].sort((a, b) => a - b);
      return [...new Set(v.slice(1).map((x, i) => x - v[i]!))];
    };
    return { dx: diff(xs), dy: diff(ys) };
  };

  it.each([1, 1.5, 2])('dpr %f', (dpr) => {
    for (const g of geoms) {
      const L = buildLayout({ ...g, dpr });
      // stage 1 日本方塊（台灣白底疊在同一位置）
      const s1 = steps(L, 1, dpr, () => true);
      expect(s1.dx, `${g.w} stage 1 左右`).toHaveLength(1);
      expect(s1.dy, `${g.w} stage 1 上下`).toEqual(s1.dx);
      expect(s1.dx[0]! % 1000, `${g.w} stage 1 整數像素`).toBe(0);
      // stage 3 每條長條
      for (const c of COUNTRIES) {
        const cx = L.labelX[c.id][3]!;
        const s3 = steps(L, 3, dpr, (x) => Math.abs(x - cx) < L.slotW / 2);
        expect(s3.dx, `${g.w} ${c.id} 左右`).toHaveLength(1);
        expect(s3.dy, `${g.w} ${c.id} 上下`).toEqual(s3.dx);
        expect(s3.dx[0]! % 1000, `${g.w} ${c.id} 整數像素`).toBe(0);
      }
    }
  });
});
