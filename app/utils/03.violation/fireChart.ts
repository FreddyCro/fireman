// 03 工廠、倉庫火災件數捲動動畫（components/03.violation/ViolationFireChart.vue）。中英文共用。
// 設計稿：Figma「消防員殉職 (1203 Copy)」`mmAaiCU0Cpb7qsVwAezg8C` CH 頁，
//   pc 2890:864525（1280×720 五幕）、pad 2878:223848 起（768×720 五幕）、mob 2889:381668 起（414×720 六幕）。
//   1 前 10 年：工廠、倉庫各一組點陣（1 點 = 1 件；一列 50 點由下往上排滿，餘數在最上面那列靠左，見 dotAt）
//   2 近 10 年：兩組往上增加，數字跟著跳
//   3 點陣由上往下收，各剩左下一顆；收完才放大成 9×9 方塊，標題留著
//   → 4 方塊移到第一組長條（2004）底部、標題往上移成圖表標題 → 5 長條向右長出（2004–2025）
//   mob 6：長條圖比畫面寬，長到右緣之後整張圖（座標軸、年份）跟著往左平移，標題、圖例（#133）、資料來源不動
// 三個斷點共用同一套點陣、長條尺寸與時間軸，只有擺放位置不同（LAYOUTS）。座標都是該斷點的設計 px。

import { gridDot, gridPitch } from '../chart-grid';
import { ORANGE } from '../constants';
import { SCROLL_TIMING } from '../scroll-timing';

// ── 逐年資料：從原本 PinChart 的 diagram.svg 長條高度反推（800 件 = 336.04px，四捨五入可能差 1），與正式稿長條一致 ──
// 以 desktop 稿為主：長條照稿上的高度，點陣照標籤總數（PERIODS）。
//   稿上工廠 2015–2025 長條加總 5035、標籤 4337，兩者不同，照稿不改；倉庫兩個十年加總與標籤一致。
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

/** 設計稿 1、2 的總數（數字照稿上的標籤） */
export const PERIODS = [
  { factory: 2947, warehouse: 1193 },
  { factory: 4337, warehouse: 3056 },
] as const;

/** 正式稿：工廠橘、倉庫白 */
export const COLOR: Record<SeriesId, string> = { factory: ORANGE, warehouse: '#FFFFFF' };

// ── 各斷點的擺放位置 ──
export type LayoutId = 'pc' | 'pad' | 'mob';
export interface FireChartLayout {
  frame: { w: number; h: number };
  /** 標題框（靠左）；用下緣定位，英文斷成多行時往上長。centered：設計稿 1–3 在框內置中，→ 4 才移到靠左（titleShift） */
  title: { x: number; w: number; centered: boolean; bottom: { compare: number; chart: number } };
  /** 設計稿 1、2 的年份（水平置中） */
  periodTop: number;
  /** 兩組點陣的左緣與底線；標籤在底線下 20 */
  groupX: Record<SeriesId, number>;
  dotsBottom: number;
  /** 設計稿 4、5 的圖表：左緣、圖例頂 */
  chart: { x: number; top: number };
}

export type Lang = 'zh' | 'en';

/** 標題下緣 → 年份頂（1223 設計回饋「圖表標題＆年份 GAP:20」，中英文相同；原本 10） */
export const PERIOD_GAP = 20;
/** 長條圖標題下緣 → 圖例頂（1223 設計回饋：中文 20、英文 24；原本 pc／pad 18、mob 20） */
export const LEGEND_GAP: Record<Lang, number> = { zh: 20, en: 24 };
/** 年份頂 → 點陣底線：年份 35 ＋ 年份到近 10 年工廠點陣頂約 17 ＋ 點陣 87 排（稿上中英文都一樣，沿用原本的距離） */
const PERIOD_TO_DOTS = 314.4;
/**
 * 設計稿 1、2 的點陣底線。1223 設計回饋稿把整組（標題～增減）在 720 高的 frame 裡上下置中，
 * 標籤變成三行、英文標題兩行，所以中英文位置不同（照稿量，原本中英文都是 519.7／mob 544.7）：
 *   中文 pc／pad 481.5（標題一行）；英文 pc／pad 512.5（標題兩行、標籤字小）；
 *   mob 標題多一行，整組往下半行：英文稿 534.5（＝pc＋22）；中文 mob 沒有新稿，照同樣的置中推 pc＋25。
 */
const DOTS_BOTTOM: Record<Lang, Record<LayoutId, number>> = {
  zh: { pc: 481.5, pad: 481.5, mob: 506.5 },
  en: { pc: 512.5, pad: 512.5, mob: 534.5 },
};

/** 各斷點不分語系的部分：frame、標題框寬、點陣水平位置、長條圖位置 */
type LayoutBase = Pick<FireChartLayout, 'frame' | 'groupX' | 'chart'> & { titleX: number; titleW: number };
const BASE: Record<LayoutId, LayoutBase> = {
  // 內容欄 620（330–950）
  pc: {
    frame: { w: 1280, h: 720 },
    titleX: 330,
    titleW: 620,
    groupX: { factory: 455, warehouse: 675 },
    chart: { x: 330, top: 149.46 },
  },
  // 圖表同 pc 寬 620（74–694）；設計稿 1–3 的標題框原本 574（置中），沿用圖表的 620
  pad: {
    frame: { w: 768, h: 720 },
    titleX: 74,
    titleW: 620,
    groupX: { factory: 199, warehouse: 419 },
    chart: { x: 74, top: 149.46 },
  },
  // 內文欄 362（26–388）；長條圖 620 寬超出畫面，靠平移（chartPan）看後半
  mob: {
    frame: { w: 414, h: 720 },
    titleX: 26,
    titleW: 362,
    groupX: { factory: 32, warehouse: 232 },
    chart: { x: 26, top: 175.46 },
  },
};

function buildLayout(id: LayoutId, lang: Lang): FireChartLayout {
  const { titleX, titleW, ...base } = BASE[id];
  const dotsBottom = DOTS_BOTTOM[lang][id];
  const periodTop = dotsBottom - PERIOD_TO_DOTS;
  return {
    ...base,
    title: {
      x: titleX,
      w: titleW,
      // 1224 設計師回饋：中文 pc、pad（框中線 ＝ 年份、兩組點陣的共同中線：pc 640、pad 384）
      centered: lang === 'zh' && id !== 'mob',
      bottom: { compare: periodTop - PERIOD_GAP, chart: base.chart.top - LEGEND_GAP[lang] },
    },
    periodTop,
    dotsBottom,
  };
}

const buildAll = (lang: Lang) =>
  Object.fromEntries((['pc', 'pad', 'mob'] as const).map((id) => [id, buildLayout(id, lang)])) as Record<
    LayoutId,
    FireChartLayout
  >;

/** 各語系、各斷點的版面（元件依目前語系取） */
export const LAYOUTS_BY_LANG: Record<Lang, Record<LayoutId, FireChartLayout>> = {
  zh: buildAll('zh'),
  en: buildAll('en'),
};
/** 中文版面（測試、預設用） */
export const LAYOUTS = LAYOUTS_BY_LANG.zh;

/**
 * 中文 pc、pad 標題的水平位移（1224 設計師回饋：點陣階段置中，變成長條圖時移到靠左）：move 0 置中 → 1 靠左。
 * 標題寬＝文字寬（max-content），所以「框寬一半 − 自己寬度一半」就是置中，不用量字寬，字型載入、縮放都不會偏；
 * move 同標題上移的 titleMove，水平、垂直一起走，路徑是直線。其他版面不位移。
 */
export function titleShift(L: FireChartLayout, move: number): string | undefined {
  if (!L.title.centered) return undefined;
  const k = 1 - move;
  return `translateX(calc(${(L.title.w / 2) * k}px - ${50 * k}%))`;
}

export const LABEL_GAP = 20;

/**
 * 點陣：點 2.06、點距 ≈3.02（一列 50 點剛好寬 150）。上下也用同一個點距
 * （1223 設計回饋「上下左右都等距」；原本列距 2.867）。實際畫的時候點距再換成整數裝置像素（dotGrid）。
 */
export const DOT = { size: 2.06, pitch: (150 - 2.06) / 49, cols: 50 };
export const GROUP_W = (DOT.cols - 1) * DOT.pitch + DOT.size; // 150
/**
 * 整數像素的點距最多比理想點距大幾倍：點陣往上長，近 10 年工廠 87 排超過就會壓到上面的年份
 * （點陣底線到年份底約 279，87 排 × 3.02 ≈ 262，留 5%）
 */
const DOT_MAX_GROW = 1.05;

/** 標籤中心 */
export const labelX = (L: FireChartLayout, id: SeriesId) => L.groupX[id] + GROUP_W / 2;

/**
 * 第 i 點（0 起算）的左上角：一列 50 顆由左往右、滿一列才往上一列（#131 設計回饋：每一排都填滿，
 * 餘數只在最上面那排、靠左；原本是 10 列一塊、塊內逐欄排的左高右低階梯）。
 * 1 → 2 增加的點接在最上面那排的右邊，→ 3 反過來由最上面那排的右邊往回收。
 */
export function dotAt(L: FireChartLayout, i: number, id: SeriesId) {
  const row = Math.floor(i / DOT.cols);
  const col = i % DOT.cols;
  return { x: L.groupX[id] + col * DOT.pitch, y: L.dotsBottom - DOT.size - row * DOT.pitch };
}

/**
 * 點陣的整數像素格子（單位都是裝置像素；px = 一個裝置像素等於幾個設計 px）。
 * #131（1223 設計回饋「上下左右都等距、有摩爾紋」）：點距 3.02 ÷ px 通常不是整數，原本逐顆四捨五入，
 * 間距 4、5px 混在一起（dpr 1.5）。改成點距先取整數（gridPitch）、左右上下同一個值，
 * 每顆點都是「原點 + 第幾欄／排 × 點距」。整組寬度因此跟稿差一點，所以以標籤中心水平置中、底邊貼齊點陣底線。
 * pitch：點距；n：點的邊長；left：第 0 欄左緣；bottom：第 0 排下緣。
 */
export interface DotGrid {
  pitch: number;
  n: number;
  left: number;
  bottom: number;
}

export function dotGrid(L: FireChartLayout, id: SeriesId, px: number): DotGrid {
  const pitch = gridPitch(DOT.pitch / px, DOT_MAX_GROW);
  const n = gridDot(pitch, DOT.size / DOT.pitch);
  const w = (DOT.cols - 1) * pitch + n;
  return { pitch, n, left: Math.round(labelX(L, id) / px - w / 2), bottom: Math.round(L.dotsBottom / px) };
}

/** 第 i 點的左上角（裝置像素），排法同 dotAt */
export const dotGridAt = (g: DotGrid, i: number) => ({
  x: g.left + (i % DOT.cols) * g.pitch,
  y: g.bottom - g.n - Math.floor(i / DOT.cols) * g.pitch,
});

/**
 * 設計稿 4、5 的圖表，座標相對 (chart.x, chart.top)＝圖例頂、圖表左緣；寬 620。
 * 長條水平位置照稿（一年一組：工廠＋倉庫），800 件 = 336.04px。
 */
export const CHART = {
  w: 620,
  base: 400.8, // 0 的 y（刻度線 400.62、長條底 400.98）
  plotTop: 64.58, // 800 的 y
  maxValue: 800,
  tickStep: 100,
  tickRight: 44.83, // 刻度短線右端
  barX0: { factory: 54.03, warehouse: 64.44 } as Record<SeriesId, number>,
  barPitch: 26.0096,
  barW: 9.36,
  yearY: 430.5, // 年份文字中心
  noteTop: 467.08,
};
/** 收完之後放大的方塊（稿上 9×9，最後貼在第一組長條底部） */
export const HERO = 9;
const PLOT_H = CHART.base - CHART.plotTop;
export const valueH = (v: number) => (v / CHART.maxValue) * PLOT_H;
export const barX = (id: SeriesId, i: number) => CHART.barX0[id] + i * CHART.barPitch;
/** 年份置中在同一年兩根長條的中間 */
export const yearX = (i: number) => (CHART.barX0.factory + CHART.barX0.warehouse + CHART.barW) / 2 + i * CHART.barPitch;

/**
 * mob：長條圖右緣超出內文欄時往左平移的量（px）。長出來的最前緣碰到內文欄右緣（frame.w − chart.x）後跟著走，
 * 2025 長滿時圖表右緣剛好貼齊內文欄右緣（稿 6：平移 258）。pc、pad 圖表放得下，恆為 0。
 */
export function chartPan(L: FireChartLayout, bars: number) {
  const max = Math.max(0, L.chart.x + CHART.w - (L.frame.w - L.chart.x));
  if (!max || bars <= 0) return 0;
  const front = L.chart.x + barX('warehouse', 0) + CHART.barW + (bars - 1) * CHART.barPitch;
  return Math.min(max, Math.max(0, front - (L.frame.w - L.chart.x)));
}

// ── 時間軸：跑道進度 0～1 切成幾段，權重 ≈ 捲動距離 ──
// 前面是一般捲動的段落、後面是一般捲動的訪談段落，所以頭尾不做原地淡入淡出：舞台帶著設計稿 1 捲上來、
// 結束時帶著設計稿 5（mob 為 6）捲走。
const PHASES = [
  ['hold1', 0.6], // 設計稿 1 停留
  ['grow', 2.2], // 1 → 2：兩組點往上增加、數字跟著跳
  ['hold2', 0.6], // 設計稿 2 停留
  ['collapse', 1.2], // → 3：由上往下收到各剩一顆，年份與標籤淡出
  ['enlarge', 0.4], // 收完之後兩顆點才放大
  ['align', 1.2], // → 4：移到第一組長條底部、標題上移，圖表框淡入
  ['bars', 2.4], // → 5：長條向右長出（mob 長到右緣後跟著平移 → 6）
  ['hold3', 0.5], // 最後一幕停留
] as const;
export type PhaseName = (typeof PHASES)[number][0];
const TOTAL = PHASES.reduce((s, [, w]) => s + w, 0);
/** 跑道高度（vh）：一個視窗高＋每單位權重 SCROLL_TIMING.fireChartUnitVh（同 02） */
export const TRACK_VH = Math.round(100 + TOTAL * SCROLL_TIMING.fireChartUnitVh);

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
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const phase = (p: number, name: PhaseName) => {
  const [a, b] = RANGES[name];
  return clamp01((p - a) / (b - a));
};

/** 減少動態：只停在設計稿 1、2 與最後一幕 */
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
  /** 設計稿 1、2 的年份與標籤 */
  compareOpacity: number;
  /** 設計稿 4、5 的圖表框 */
  chartOpacity: number;
  /** 標題從點陣上方移到圖表上方的進度 */
  titleMove: number;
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
    titleMove: smooth(align),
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
/** px：一個裝置像素等於幾個設計 px。點照整數像素格子畫（dotGrid），間距才會一樣、不會糊 */
export function drawFireChart(ctx: CanvasRenderingContext2D, L: FireChartLayout, s: FireChartState, px = 1) {
  const ax = smooth(clamp01(s.align / 0.5));
  const ay = smooth(clamp01((s.align - 0.5) / 0.5));
  const chartX = L.chart.x - chartPan(L, s.bars);
  // 長出來時兩顆方塊退場（併入第一組長條）
  const heroFade = 1 - clamp01(s.bars / 1.2);

  for (const id of SERIES) {
    ctx.fillStyle = COLOR[id];
    const g = dotGrid(L, id, px);
    const size = g.n * px;
    // 點陣（左下那一顆在放大前也照點陣畫）
    const shown = shownAt(id, s);
    const from = s.enlarge > 0 ? 1 : 0;
    if (shown > from) {
      ctx.beginPath();
      for (let i = from; i < shown; i++) {
        const d = dotGridAt(g, i);
        ctx.rect(d.x * px, d.y * px, size, size);
      }
      ctx.fill();
    }
    // 主角方塊：以左下角為準（格子上實際畫的那顆）放大 → 移到第一根長條底部
    if (s.enlarge > 0 && heroFade > 0) {
      const x0 = g.left * px;
      const y0 = g.bottom * px;
      const x1 = chartX + barX(id, 0);
      const y1 = L.chart.top + CHART.base;
      const side = lerp(size, HERO, smooth(s.enlarge));
      ctx.globalAlpha = heroFade;
      ctx.fillRect(lerp(x0, x1, ax), lerp(y0, y1, ay) - side, side, side);
      ctx.globalAlpha = 1;
    }
  }

  if (s.align <= 0) return;

  // 長條：第 i 組在 bars 走到 i～i+1 時長滿
  ctx.save();
  ctx.translate(chartX, L.chart.top);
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
