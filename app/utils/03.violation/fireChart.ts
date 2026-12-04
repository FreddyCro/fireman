// 03 工廠、倉庫火災件數：pc 版捲動動畫（components/03.violation/ViolationFireChart.vue）。中英文共用。
// ⚠️ 模擬稿：1130 標籤 14「工廠、倉庫圖表會調整成跟第一個殉職數圖表一樣的量化形式排列」，設計師還沒出稿，
//   先照 02 的殉職數圖表（utils/02.no-trapped/fireChart.ts，設計稿 CH 2726:218165）同一套畫面與時間軸模擬：
//   1 前 10 年：工廠、倉庫各一組點陣（1 點 = 1 件，一列 50 點，由下往上排）
//   2 近 10 年：兩組同規格往上增加，數字跟著跳，最後標出增加數
//   3 兩組由上往下一列一列消失，各剩左下一顆；收完才放大
//   → 4 移到第一組長條（2004）底部 → 5 長條向右長出（2004–2025）
// 平板、手機沿用 ui/PinChart（同 02，設計師只改 pc）。
// 座標全部是 1280×720 設計 px；版面（標題、標籤、圖表框）沿用 02 的位置。

import { ORANGE } from '../constants';

// ── 逐年資料：從 public/img/violation/diagram.svg 的長條高度反推（800 件 = 336.04px，四捨五入可能差 1）──
// 以 desktop 稿為主：長條照稿上的高度（＝ diagram.svg），點陣照圖例總數（PERIODS）。
//   稿上工廠 2015–2025 長條加總 5035、圖例 4337，兩者不同，照稿不改；倉庫兩個十年加總與圖例一致。
export const YEARS = Array.from({ length: 22 }, (_, i) => 2004 + i); // 2004–2025
export const FACTORY = [
  445, 399, 396, 309, 264, 224, 211, 194, 170, 175, 163, 186, 180, 720, 691, 570, 567, 526, 420, 420, 397, 358,
];
export const WAREHOUSE = [
  155, 121, 139, 109, 121, 94, 123, 94, 80, 78, 79, 81, 81, 294, 341, 357, 339, 357, 324, 334, 281, 267,
];

export const SERIES = ['factory', 'warehouse'] as const;
export type SeriesId = (typeof SERIES)[number];
export const VALUES: Record<SeriesId, number[]> = { factory: FACTORY, warehouse: WAREHOUSE };

/** 設計稿 1、2 的總數（數字照稿：chart.slides 的圖例） */
export const PERIODS = [
  { factory: 2947, warehouse: 1193 },
  { factory: 4337, warehouse: 3056 },
] as const;

/** 跟 03 原本的長條圖同色（utils/03.violation/chart.ts） */
export const COLOR: Record<SeriesId, string> = { factory: ORANGE, warehouse: '#C1A165' };

// ── 版面（設計 px，1280×720 frame）──
export const FRAME = { w: 1280, h: 720 };
/** 點陣底線（同 02 圓點區下緣） */
const AREA_BOTTOM = 570.5;

/**
 * 點陣：一列 50 點、間距 4、點 2.4（約 02 火災點 1.15／2 的兩倍）。
 * 件數比 02 少一個數量級，點放大才撐得出量體：最多 4337 點＝87 列、高 348，收在 02 的圓點區（高 384）內。
 */
export const DOT = { size: 2.4, pitch: 4, cols: 50 };
const GROUP_W = DOT.cols * DOT.pitch; // 200
const GROUP_GAP = 160;
/** 兩組左緣（整組置中）與標籤中心 */
export const GROUP_X: Record<SeriesId, number> = {
  factory: FRAME.w / 2 - GROUP_GAP / 2 - GROUP_W,
  warehouse: FRAME.w / 2 + GROUP_GAP / 2,
};
export const labelX = (id: SeriesId) => GROUP_X[id] + GROUP_W / 2;
/** 標題、年份、標籤的 top（同 02） */
export const TEXT_TOP = { title: 59.5, period: 129.5, labels: 590.5 };

/** 第 i 點（0 起算，由下而上、每列由左而右）的左上角 */
export function dotAt(i: number, id: SeriesId) {
  const row = Math.floor(i / DOT.cols);
  const col = i % DOT.cols;
  const inset = (DOT.pitch - DOT.size) / 2;
  return { x: GROUP_X[id] + col * DOT.pitch + inset, y: AREA_BOTTOM - (row + 1) * DOT.pitch + inset };
}

/**
 * 設計稿 5 的圖表：frame 內 (330, 92)、寬 620（同 02）；以下座標相對圖表左上。
 * 長條水平位置照 diagram.svg（一年一組：工廠＋倉庫），垂直套 02 的繪圖區（0 在 412.33、上緣 117.19）。
 */
export const CHART = {
  x: 330,
  y: 92,
  w: 620,
  base: 412.33, // 0 的 y
  plotTop: 117.19, // 800 的 y
  maxValue: 800,
  tickStep: 100,
  barX0: { factory: 54.027, warehouse: 64.439 } as Record<SeriesId, number>,
  barPitch: 26.0096,
  barW: 9.36,
  legendTop: 54.75,
  yearTop: 433.4, // 年份文字中心
  noteTop: 470,
};
const PLOT_H = CHART.base - CHART.plotTop;
export const valueH = (v: number) => (v / CHART.maxValue) * PLOT_H;
export const barX = (id: SeriesId, i: number) => CHART.barX0[id] + i * CHART.barPitch;
/** 年份置中在同一年兩根長條的中間 */
export const yearX = (i: number) => (CHART.barX0.factory + CHART.barX0.warehouse + CHART.barW) / 2 + i * CHART.barPitch;

// ── 時間軸：跑道進度 0～1 切成幾段，權重 ≈ 捲動距離 ──
// 前面是一般捲動的段落、後面是一般捲動的訪談段落，所以頭尾不做原地淡入淡出：舞台帶著設計稿 1 捲上來、
// 結束時帶著設計稿 5 捲走（同 PinChart）。
const PHASES = [
  ['hold1', 0.6], // 設計稿 1 停留
  ['grow', 2.2], // 1 → 2：兩組點往上增加、數字跟著跳
  ['hold2', 0.6], // 設計稿 2 停留
  ['collapse', 1.2], // → 3：由上往下收到各剩一顆，文字淡出
  ['enlarge', 0.4], // 收完之後兩顆點才放大
  ['align', 1.2], // → 4：移到第一組長條底部，圖表框淡入
  ['bars', 2.4], // → 5：長條向右長出
  ['hold3', 0.5], // 設計稿 5 停留
] as const;
export type PhaseName = (typeof PHASES)[number][0];
const TOTAL = PHASES.reduce((s, [, w]) => s + w, 0);
/** 跑道高度（vh）：一個視窗高＋每單位權重 70vh（同 02） */
export const TRACK_VH = Math.round(100 + TOTAL * 70);

const RANGES = (() => {
  let acc = 0;
  return Object.fromEntries(
    PHASES.map(([name, w]) => {
      const r = [acc / TOTAL, (acc + w) / TOTAL] as const;
      acc += w;
      return [name, r];
    }),
  ) as Record<PhaseName, readonly [number, number]>;
})();

export const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
export const phase = (p: number, name: PhaseName) => {
  const [a, b] = RANGES[name];
  return clamp01((p - a) / (b - a));
};

/** 減少動態：只停在設計稿 1、2、5 三個畫面 */
export function snapReduced(p: number) {
  if (p < RANGES.grow[0] + (RANGES.grow[1] - RANGES.grow[0]) / 2) return 0;
  if (p < RANGES.collapse[0]) return RANGES.hold2[0];
  return 1;
}

// ── 每個捲動位置的畫面狀態 ──
export interface FireChartState {
  /** 1 → 2 的進度（點的增加、數字） */
  grow: number;
  /** → 3 依序消失的進度 */
  collapse: number;
  /** 收完之後兩顆點放大的進度 */
  enlarge: number;
  align: number;
  /** 長出來的位置：0 → YEARS.length */
  bars: number;
  /** 設計稿 1、2 的文字 */
  compareOpacity: number;
  /** 設計稿 5 的圖表框 */
  chartOpacity: number;
}

export function stateAt(p: number): FireChartState {
  const collapse = phase(p, 'collapse');
  const align = phase(p, 'align');
  const bars = phase(p, 'bars');
  return {
    grow: phase(p, 'grow'),
    collapse,
    enlarge: phase(p, 'enlarge'),
    align,
    bars: bars * YEARS.length,
    compareOpacity: 1 - clamp01(collapse / 0.4),
    // 同 02：框先半透明淡入，長出來時才變實
    chartOpacity: clamp01((align - 0.5) / 0.5) * 0.35 + clamp01(bars / 0.3) * 0.65,
  };
}

/** 1 → 2 的數字＝畫面上的點數 */
export function countsAt(grow: number): Record<SeriesId, number> {
  const [before, after] = PERIODS;
  return {
    factory: before.factory + Math.round((after.factory - before.factory) * grow),
    warehouse: before.warehouse + Math.round((after.warehouse - before.warehouse) * grow),
  };
}

/** → 3 由上往下收：還看得見的點數（至少留左下那一顆） */
export function shownAt(id: SeriesId, s: FireChartState) {
  if (s.collapse <= 0) return countsAt(s.grow)[id];
  const n = PERIODS[1][id];
  return Math.max(1, n - Math.round((n - 1) * s.collapse));
}

// ── 畫（Canvas，設計 px）──
/** px：一個裝置像素等於幾個設計 px。點對齊整數像素，避免反鋸齒糊成一片 */
export function drawFireChart(ctx: CanvasRenderingContext2D, s: FireChartState, px = 1) {
  const snap = (v: number) => Math.round(v / px) * px;
  const size = Math.max(1, Math.round(DOT.size / px)) * px;
  const heroR = CHART.barW / 2;
  const ax = smooth(clamp01(s.align / 0.5));
  const ay = smooth(clamp01((s.align - 0.5) / 0.5));
  // 長出來時兩顆點退場（併入第一組長條）
  const heroFade = 1 - clamp01(s.bars / 1.2);

  for (const id of SERIES) {
    ctx.fillStyle = COLOR[id];
    // 點陣（左下那一顆在放大前也照點陣畫）
    const shown = shownAt(id, s);
    const from = s.enlarge > 0 ? 1 : 0;
    if (shown > from) {
      ctx.beginPath();
      for (let i = from; i < shown; i++) {
        const d = dotAt(i, id);
        ctx.rect(snap(d.x), snap(d.y), size, size);
      }
      ctx.fill();
    }
    // 主角點：放大 → 移到第一根長條底部
    if (s.enlarge > 0 && heroFade > 0) {
      const d = dotAt(0, id);
      const x0 = d.x + DOT.size / 2;
      const y0 = d.y + DOT.size / 2;
      const x1 = CHART.x + barX(id, 0) + CHART.barW / 2;
      const y1 = CHART.y + CHART.base - heroR;
      ctx.globalAlpha = heroFade;
      ctx.beginPath();
      ctx.arc(lerp(x0, x1, ax), lerp(y0, y1, ay), lerp(DOT.size / 2, heroR, smooth(s.enlarge)), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  if (s.align <= 0) return;

  // 長條：第 i 組在 bars 走到 i～i+1 時長滿
  ctx.save();
  ctx.translate(CHART.x, CHART.y);
  ctx.globalAlpha = lerp(0.3, 1, clamp01(s.bars / 1.5));
  for (const id of SERIES) {
    ctx.fillStyle = COLOR[id];
    VALUES[id].forEach((v, i) => {
      const f = clamp01(s.bars - i);
      if (!v || f <= 0) return;
      const h = valueH(v) * smooth(f);
      ctx.fillRect(barX(id, i), CHART.base - h, CHART.barW, h);
    });
  }
  ctx.restore();
}
