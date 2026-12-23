// 03 工廠、倉庫火災件數捲動動畫：點數跟稿上的數字一致、點陣排法照稿、時間軸頭尾正確、mob 平移量照稿
import { describe, expect, it } from 'vitest';
import {
  chartPan,
  countsAt,
  DOT,
  dotAt,
  dotGrid,
  dotGridAt,
  FACTORY,
  GROUP_W,
  labelX,
  LABEL_GAP,
  LAYOUTS,
  LAYOUTS_BY_LANG,
  LEGEND_GAP,
  PERIOD_GAP,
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

  it('逐列由左往右、由下往上：第 1 顆在右邊，滿 50 顆才換上一列（#131 由左到右一排排增加）', () => {
    const a = dotAt(pc, 0, 'factory');
    const right = dotAt(pc, 1, 'factory');
    const up = dotAt(pc, DOT.cols, 'factory');
    expect(right.y).toBe(a.y);
    expect(right.x).toBeCloseTo(a.x + DOT.pitch, 5);
    expect(up.x).toBe(a.x);
    // 1223 設計回饋：上下左右都等距（原本上下 2.867、左右 3.02）
    expect(a.y - up.y).toBeCloseTo(DOT.pitch, 5);
  });

  /** n 顆點各列的點數（由下往上）與最上面那列的最左 x */
  const rowsOf = (n: number) => {
    const rows = new Map<number, number[]>();
    for (let i = 0; i < n; i++) {
      const d = dotAt(pc, i, 'factory');
      const key = Math.round(d.y * 1000);
      rows.set(key, [...(rows.get(key) ?? []), d.x]);
    }
    return [...rows.entries()].sort((p, q) => q[0] - p[0]).map(([, xs]) => xs);
  };

  // #131：每一排都要填滿，餘數只會在第一排（最上面那排，靠左）
  it.each([
    ['前 10 年工廠', PERIODS[0].factory],
    ['前 10 年倉庫', PERIODS[0].warehouse],
    ['近 10 年工廠', PERIODS[1].factory],
    ['近 10 年倉庫', PERIODS[1].warehouse],
    ['剛好整除', DOT.cols * 3],
    ['不滿一排', 7],
    ['只有一顆', 1],
  ])('%s（%i 顆）：除了最上面那排，每排都是滿的；最上面那排靠左', (_, n) => {
    const rows = rowsOf(n);
    expect(rows).toHaveLength(Math.ceil(n / DOT.cols));
    rows.slice(0, -1).forEach((xs) => expect(xs).toHaveLength(DOT.cols));
    const top = rows.at(-1)!;
    expect(top).toHaveLength(n % DOT.cols || DOT.cols);
    expect(Math.min(...top)).toBe(pc.groupX.factory);
  });

  // → 3 收的時候畫前 shownAt 顆（見 drawFireChart），所以是反過來由最上面那排的右邊往回收，最後剩左下那顆
  it('1 → 2 增加的點接在最上面那排的右邊', () => {
    // 1 → 2 增加的第一顆：接在前 10 年最上面那排的後面（同一列、往右一格）
    const n = PERIODS[0].factory;
    const last = dotAt(pc, n - 1, 'factory');
    const next = dotAt(pc, n, 'factory');
    if (n % DOT.cols) {
      expect(next.y).toBe(last.y);
      expect(next.x).toBeGreaterThan(last.x);
    } else {
      expect(next.x).toBe(pc.groupX.factory);
      expect(next.y).toBeLessThan(last.y);
    }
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

// #131（1223 設計回饋）：「元素沒有上下左右都等距、有摩爾紋」。點距換成裝置像素不是整數，逐顆四捨五入後
// 間距 4、5px 混在一起（dpr 1.5）。改成整數點距、左右上下同一個值（dotGrid）。
describe('violation fireChart 點陣等距（裝置像素）', () => {
  // 舞台縮放 × dpr：pc、pad 縮放 1（dpr 1、1.25、1.5、2），mob 375／360 寬縮放約 0.906／0.87（dpr 2）
  const pixelScales = { pc: [1, 1.25, 1.5, 2, 0.8], pad: [1, 1.5, 2], mob: [2 * 0.906, 2 * 0.87, 2] };
  const rows = Math.ceil(PERIODS[1].factory / DOT.cols);

  it.each(['pc', 'pad', 'mob'] as const)('%s：每一欄、每一排的間距都一樣，左右等於上下，點不黏在一起', (id) => {
    const L = LAYOUTS[id];
    for (const K of pixelScales[id])
      for (const s of SERIES) {
        const g = dotGrid(L, s, 1 / K);
        const xs = new Set<number>();
        const ys = new Set<number>();
        for (let c = 1; c < DOT.cols; c++) xs.add(dotGridAt(g, c).x - dotGridAt(g, c - 1).x);
        for (let r = 1; r < rows; r++) ys.add(dotGridAt(g, (r - 1) * DOT.cols).y - dotGridAt(g, r * DOT.cols).y);
        expect([...xs], `${id} K=${K} 左右`).toHaveLength(1);
        expect([...ys], `${id} K=${K} 上下`).toEqual([...xs]);
        expect([...xs][0]!, `${id} K=${K}`).toBeGreaterThan(g.n);
        expect(Number.isInteger(g.left) && Number.isInteger(g.bottom)).toBe(true);
      }
  });

  it.each(['pc', 'pad', 'mob'] as const)('%s：點陣以標籤為中心、底邊貼齊點陣底線，近 10 年也不壓到年份', (id) => {
    const L = LAYOUTS[id];
    for (const K of pixelScales[id])
      for (const s of SERIES) {
        const g = dotGrid(L, s, 1 / K);
        const w = (DOT.cols - 1) * g.pitch + g.n;
        expect(Math.abs((g.left + w / 2) / K - labelX(L, s)), `${id} K=${K} 置中`).toBeLessThanOrEqual(1 / K);
        expect(Math.abs(g.bottom / K - L.dotsBottom), `${id} K=${K} 底`).toBeLessThanOrEqual(1 / K);
        const top = dotGridAt(g, PERIODS[1][s] - 1).y / K;
        expect(top, `${id} K=${K} 年份`).toBeGreaterThan(L.periodTop + 35);
      }
  });
});

// 1223 設計回饋（表 51 列）：文字字級、間距照稿。設計稿 1、2 整組在 frame 裡上下置中，中英文字級、標題行數不同，位置也不同
describe('violation fireChart 版面（中英文）', () => {
  /** 點陣下方三行標籤的高度（ViolationFireChart.scss：類別＋數字−5＋增減；中文增減另 +3） */
  const LABEL_H = { zh: 44 + 44 - 5 + 3 + 35, en: 40 + 40 - 5 + 24 };

  it.each(['zh', 'en'] as const)('%s：標題下緣離年份 20、長條圖標題離圖例中文 20／英文 24，標籤不超出 frame', (lang) => {
    for (const id of ['pc', 'pad', 'mob'] as const) {
      const L = LAYOUTS_BY_LANG[lang][id];
      expect(L.periodTop - L.title.bottom.compare, ).toBe(PERIOD_GAP);
      expect(L.chart.top - L.title.bottom.chart, ).toBe(LEGEND_GAP[lang]);
      expect(L.dotsBottom + LABEL_GAP + LABEL_H[lang], ).toBeLessThan(L.frame.h);
    }
  });

  it('照稿量的點陣底線：中文 pc／pad 481.5、英文 512.5；mob 標題多一行往下（英文稿 +22、中文 +25）', () => {
    const { zh, en } = LAYOUTS_BY_LANG;
    expect(zh.pc.dotsBottom).toBe(481.5);
    expect(zh.pad.dotsBottom).toBe(zh.pc.dotsBottom);
    expect(zh.mob.dotsBottom - zh.pc.dotsBottom).toBe(25);
    expect(en.pc.dotsBottom).toBe(512.5);
    expect(en.pad.dotsBottom).toBe(en.pc.dotsBottom);
    expect(en.mob.dotsBottom - en.pc.dotsBottom).toBe(22);
    expect(LAYOUTS).toBe(zh);
  });

  it('中英文只差上下位置：點陣水平位置、長條圖位置相同', () => {
    for (const id of ['pc', 'pad', 'mob'] as const) {
      const { zh, en } = { zh: LAYOUTS_BY_LANG.zh[id], en: LAYOUTS_BY_LANG.en[id] };
      expect(en.groupX).toEqual(zh.groupX);
      expect(en.chart).toEqual(zh.chart);
      expect(en.title.x).toBe(zh.title.x);
      expect(en.title.w).toBe(zh.title.w);
    }
  });
});
