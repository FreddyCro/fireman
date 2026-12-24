// 02 重大火災 vs 殉職人數：捲動動畫（components/02.no-trapped/NoTrappedFireChart.vue），pc／pad／mob 共用。中英文共用。
// 設計稿：CH「Frame 1321314697」（2726:218165）五個 1280×720 畫面＋註記；座標全部是該 frame 的設計 px。
//   1 前 10 年：火災點一排 200 顆由下往上排滿＋殉職 17 顆（20px、間距 30、一排 5 顆）
//   2 近 10 年：火災點從最上面那排的右邊往回收到 14234 顆、殉職往上長到 27 顆
//   3 火災點繼續從最上面那排的右邊往回收，只剩左下一顆、殉職只剩左下一顆；全部收完那顆白點才放大
//   （1222 設計回饋 #131：每一排都填滿、餘數只在最上面那排靠左；火災點增減方向同殉職點，由左到右一排排。
//    原本是 50×100 一塊的 L 形 7 塊、近 10 年剩 3 塊並整組重新置中）
//   → 4 齊左、疊到折線起點與第一根長條底部 → 5 長條與折線向右長出
// pad、mob 沒有設計稿，照 03 圖表（utils/03.violation/fireChart.ts）的規則延伸（2026-12-08）：
//   同一套點陣、圖表尺寸與時間軸，只有擺放位置不同（LAYOUTS）。pad 是 pc 往左移 256（內容欄 620 放得下）；
//   mob 點陣縮 0.54 放進內文欄 362、標題在欄內折行；長條圖 620 寬超出畫面，長到右緣後整張往左平移（chartPan）。
//   點陣、殉職點的形狀與時間軸一律用 pc 的設計 px 定義，畫的時候依 layout 的 dots.scale／位置換算。

import { gridDot, gridPitch } from "../chart-grid";
import { ORANGE } from "../constants";
import { SCROLL_TIMING } from "../scroll-timing";

// ── 逐年資料：從設計稿 5 的向量反推（長條 7 人 = 295.137px、折線 7000 件 = 295.137px）──
// 火災加總：2004–2014 為 33381、2015–2025 為 14234（設計稿原寫 35085，1224 核稿改為逐年加總的 33381）。
export const YEARS = Array.from({ length: 23 }, (_, i) => 2004 + i); // 2004–2026，長條 23 根
/** 重大火災件數（折線，2004–2025） */
export const FIRES = [
  6611, 5139, 4332, 3392, 2886, 2621, 2186, 1772, 1574, 1451, 1417, 1704, 1856,
  1572, 1434, 1405, 1138, 1056, 976, 1059, 1027, 1007,
];
/** 殉職人數（長條，2004–2026） */
export const DEATHS = [
  3, 2, 0, 0, 0, 1, 0, 0, 1, 3, 7, 6, 0, 1, 7, 2, 1, 1, 0, 6, 2, 0, 1,
];

/** 設計稿 1、2 的總數（火災＝上面逐年資料的加總） */
export const PERIODS = [
  { fires: 33381, deaths: 17 },
  { fires: 14234, deaths: 27 },
] as const;

// ── 版面 ──
/** 火災點純白（設計師回饋，原本 #FFEDD9） */
export const COLOR = { fire: "#FFFFFF", death: ORANGE, line: "#FFFFFF" };

/** 圓點區：上緣 186.5、下緣 570.5（高 384） */
const AREA_TOP = 186.5;
const AREA_BOTTOM = 570.5;

/**
 * 火災點：一排固定 200 顆（#131），點距沿用原本一塊 50×100 的左右點距 99.623／50 ≈ 1.99，
 * 上下也用同一個值（1223 設計回饋「上下左右都等距」；原本上下 191.681／100 ≈ 1.92）。
 * 一排寬約 398.5；設計稿 1 的 33381 顆是 166 排滿＋最上面 181 顆、高約 332，放得進圓點區 384。
 * 實際畫的時候點距再換成整數裝置像素（fireGrid）。
 */
export const FIRE_COLS = 200;
const CELL = 99.623 / 50;
const FIRE_W = (FIRE_COLS - 1) * CELL + 1.15;
export const FIRE_DOT = 1.15;
/**
 * 整數像素的點距最多比理想點距大幾倍：點陣往上長，超過就會壓到上面的年份
 * （圓點區底到年份底約 396，167 排 × 1.99 ≈ 332，放大 1.12 倍約 372）
 */
const FIRE_MAX_GROW = 1.12;

/** 殉職點：20px、間距 30、一排 5 顆；組寬 190，點從 25 開始（排列寬 140） */
export const DEATH_DOT = 20;
const DEATH_PITCH = 30;
const DEATH_PER_ROW = 5;
const DEATH_INSET = 25;

/** 設計稿 1、2 一幕的擺放：火災組左緣、殉職組左緣（組寬 190 × scale）、標籤中心（layout px） */
interface CompareLayout {
  fireX: number;
  deathX: number;
  fireLabelX: number;
  deathLabelX: number;
}

export type LayoutId = "pc" | "pad" | "mob";
export interface FireChartLayout {
  frame: { w: number; h: number };
  /** 設計稿 1、2 的標題框：左緣、寬（文字置中），以最後一行的下緣定位，斷成多行時往上長 */
  title: { x: number; w: number; bottom: number };
  periodTop: number;
  /** 點陣區：縮放倍率（相對 pc 設計 px）、上緣（pc 的 AREA_TOP 對到這裡） */
  dots: { scale: number; top: number };
  compare: readonly [CompareLayout, CompareLayout];
  labelsTop: number;
  /** 設計稿 4、5 的圖表左上角（圖表內的座標見 CHART） */
  chart: { x: number; y: number };
}

/**
 * pc 稿的兩幕（2726:218165 設計稿 1 的位置）。火災點改成一排固定 200 顆之後，近 10 年寬度不變，
 * 兩幕擺放相同、1 → 2 不再橫移重新置中（原本設計稿 2 是 fireX 392.87、deathX 697.13）。
 */
const PC_SCENE: CompareLayout = {
  fireX: 304.231,
  deathX: 785.768,
  fireLabelX: 304.231 + FIRE_W / 2,
  deathLabelX: 880.77,
};
const PC_COMPARE = [PC_SCENE, PC_SCENE] as const;
const shiftCompare = (
  c: CompareLayout,
  dx: number,
  s = 1,
  cx = 0,
): CompareLayout => {
  const m = (x: number) => cx + (x - 640) * s + dx;
  return {
    fireX: m(c.fireX),
    deathX: m(c.deathX),
    fireLabelX: m(c.fireLabelX),
    deathLabelX: m(c.deathLabelX),
  };
};
/** mob 點陣縮放：設計稿 1 的點陣（pc 304–951，寬 647）剛好放進內文欄 362（26–388） */
const MOB_SCALE = 0.54;
/**
 * 設計稿 1、2 整組往上移（#131、#132 設計稿 pc_內文圖1119-02）：標籤改成類別、數值、增減三行（44＋44＋35），
 * 標題、年份、點陣、標籤一起往上 24 才放得下（稿上量到標題中線 60、年份 124、點陣底 545、類別中線 589，誤差約 ±2）。
 * 原本：標題下緣 109.5、年份頂 129.5、點陣 186.5–570.5、標籤頂 590.5。
 */
const COMPARE_DY = -24;

export const LAYOUTS: Record<LayoutId, FireChartLayout> = {
  pc: {
    frame: { w: 1280, h: 720 },
    title: { x: 330, w: 620, bottom: 109.5 + COMPARE_DY },
    periodTop: 129.5 + COMPARE_DY,
    dots: { scale: 1, top: AREA_TOP + COMPARE_DY },
    compare: PC_COMPARE,
    labelsTop: 590.5 + COMPARE_DY,
    chart: { x: 330, y: 92 },
  },
  // 同 03 pad：frame 768，內容欄 620（74–694）＝ pc 往左移 256，垂直位置同 pc
  pad: {
    frame: { w: 768, h: 720 },
    title: { x: 74, w: 620, bottom: 109.5 + COMPARE_DY },
    periodTop: 129.5 + COMPARE_DY,
    dots: { scale: 1, top: AREA_TOP + COMPARE_DY },
    compare: [
      shiftCompare(PC_COMPARE[0], 0, 1, 384),
      shiftCompare(PC_COMPARE[1], 0, 1, 384),
    ],
    labelsTop: 590.5 + COMPARE_DY,
    chart: { x: 74, y: 92 },
  },
  // 同 03 mob：frame 414、內文欄 362（26–388）。點陣以畫面中線（207）為中心縮 0.54；
  // 標題兩～三行，整組往下放讓內容在畫面中間；圖表往下 18，英文三行標題才放得下
  mob: {
    frame: { w: 414, h: 720 },
    title: { x: 26, w: 362, bottom: 210 },
    periodTop: 220,
    dots: { scale: MOB_SCALE, top: 300 },
    compare: [
      shiftCompare(PC_COMPARE[0], 0, MOB_SCALE, 207),
      shiftCompare(PC_COMPARE[1], 0, MOB_SCALE, 207),
    ],
    labelsTop: 527,
    chart: { x: 26, y: 110 },
  },
};

/** 設計稿 5 的圖表：寬 620，以下座標相對圖表左上（LAYOUTS 的 chart） */
export const CHART = {
  w: 620,
  base: 412.33, // 0 的 y
  plotTop: 117.19, // 7000／7 的 y
  barX0: 61,
  barPitch: 22.8954,
  barW: 16.306,
  lineX0: 68.27,
  linePitch: 22.937,
  maxFires: 7000,
  maxDeaths: 7,
  legendTop: 54.75,
  yearTop: 433.4, // 年份文字中心
  yearX0: 58.1,
  yearPitch: 23,
  noteTop: 470,
};
const PLOT_H = CHART.base - CHART.plotTop;
export const fireY = (v: number) => CHART.base - (v / CHART.maxFires) * PLOT_H;
export const deathH = (v: number) => (v / CHART.maxDeaths) * PLOT_H;
export const lineX = (i: number) => CHART.lineX0 + i * CHART.linePitch;
export const barX = (i: number) => CHART.barX0 + i * CHART.barPitch;

/**
 * 長條圖比內文欄寬時（mob）往左平移的量（同 03 的 chartPan）：長出來的最前緣碰到內文欄右緣（frame.w − chart.x）之後開始平移。
 * 02 最後一根長條右邊還有右側座標軸（約 39px），只追長條前緣的話長完時右軸還在畫面外，
 * 所以平移量依前緣超出的比例放大，最後一根長滿時剛好平移到底、圖表右緣（含右軸）貼齊內文欄右緣。
 * pc、pad 放得下，恆為 0。
 */
export function chartPan(L: FireChartLayout, grow: number) {
  const right = L.frame.w - L.chart.x;
  const max = Math.max(0, L.chart.x + CHART.w - right);
  if (!max || grow <= 0) return 0;
  const frontAt = (g: number) => L.chart.x + barX(0) + CHART.barW + (Math.min(g, YEARS.length) - 1) * CHART.barPitch;
  const over = frontAt(YEARS.length) - right;
  return max * clamp01((frontAt(grow) - right) / over);
}

// ── 時間軸：跑道進度 0～1 切成幾段，權重 ≈ 捲動距離 ──
/** 原地淡入淡出的權重：與 PinText、大標同一個長度（SCROLL_TIMING.pinFadeVh） */
const FADE = SCROLL_TIMING.pinFadeVh / SCROLL_TIMING.fireChartUnitVh;
const PHASES = [
  ["enter", FADE], // 原地淡入（設計師回饋：圖表原地淡入再接綁捲動的動態）
  ["hold1", 0.6], // 設計稿 1 停留
  ["shrink", 2.2], // 1 → 2：火災點減少、殉職點增加、整組重新置中
  ["hold2", 0.6], // 設計稿 2 停留
  ["collapse", 1.2], // → 3：依序收到只剩兩顆點，文字淡出
  ["enlarge", 0.4], // 收完之後，左下那顆白點才放大
  ["align", 1.2], // → 4：齊左、疊到圖表起點，圖表框淡入
  ["grow", 2.4], // → 5：長條與折線向右長出
  ["hold3", 0.5], // 設計稿 5 停留
  ["exit", FADE], // 原地淡出，接下一段原地淡入的文字
] as const;
export type PhaseName = (typeof PHASES)[number][0];
const TOTAL = PHASES.reduce((s, [, w]) => s + w, 0);
/** 跑道高度（vh）：一個視窗高＋每單位權重 SCROLL_TIMING.fireChartUnitVh */
export const TRACK_VH = Math.round(100 + TOTAL * SCROLL_TIMING.fireChartUnitVh);

/** 每段的起訖（0～1） */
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
/** 某段的區段進度 0～1 */
export const phase = (p: number, name: PhaseName) => {
  const [a, b] = RANGES[name];
  return clamp01((p - a) / (b - a));
};

/** 減少動態：只停在設計稿 1、2、5 三個畫面 */
export function snapReduced(p: number) {
  if (p < RANGES.shrink[0] + (RANGES.shrink[1] - RANGES.shrink[0]) / 2)
    return 0;
  if (p < RANGES.collapse[0]) return RANGES.hold2[0];
  return 1;
}

// ── 火災點 ──
export interface FireDots {
  /** 第 i 顆的左上角（pc 設計 px）：第 floor(i / 200) 排（由下往上）、第 i % 200 欄（由左往右） */
  x: Float32Array;
  y: Float32Array;
  /** 留到最後那一顆（第 0 顆，左下角）；另外畫，不進點陣快取 */
  keep: number;
  /** 1 → 2 消失的顆數 */
  removed: number;
  /** 留到設計稿 2 的顆數 */
  survivors: number;
}

/**
 * 設計稿 1 的點陣：一排 200 顆、由左往右，排滿才往上一排；每一排都是滿的，餘數只在最上面那排、靠左（#131）。
 * 看得到的永遠是前 shown 顆（見 firesShown）：減少時從最上面那排的最右邊開始消失，跟殉職點反過來長的方向一致，
 * 1 → 2 收到 14234 顆、→ 3 收到只剩左下那一顆。
 */
export function buildFireDots(): FireDots {
  const [before, after] = PERIODS;
  const n = before.fires;
  const x = new Float32Array(n);
  const y = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    x[i] = (i % FIRE_COLS) * CELL;
    y[i] = AREA_BOTTOM - (Math.floor(i / FIRE_COLS) + 1) * CELL;
  }
  return { x, y, keep: 0, removed: before.fires - after.fires, survivors: after.fires };
}

/** 1 → 2 已收 removed 顆、→ 3 已收 collapsed 顆時看得到的顆數（第 0～shown−1 顆；至少留第 0 顆） */
export function firesShown(dots: FireDots, removed: number, collapsed: number) {
  return Math.max(1, dots.x.length - removed - collapsed);
}

// ── 火災點的快取畫法 ──
// 3.5 萬顆點每格都逐顆 rect 太慢（pad、mob 捲動卡頓）。看得到的是第 1～shown−1 顆（第 0 顆另外畫），
// 排成一排排的，所以任何時候都能用最多三個矩形（第 0 排扣掉第 0 顆、中間整排、最上面那排的前半）框住：
// 點陣先整片畫進離屏 canvas 一次，之後每格只用這幾個矩形 clip，再 drawImage 一次。

/** 一個矩形範圍：第 r0～r1−1 排、第 c0～c1−1 欄（排由下往上、欄由左往右數） */
export interface DotRect {
  r0: number;
  r1: number;
  c0: number;
  c1: number;
}

/** 第 1～shown−1 顆用幾個矩形表示（跟逐顆判斷「i ≥ shown 不畫、第 0 顆另外畫」完全一致，測試逐顆驗證） */
export function visibleDotRects(_dots: FireDots, shown: number): DotRect[] {
  const out: DotRect[] = [];
  const a = 1;
  const e = shown;
  if (a >= e) return out;
  let ra = Math.floor(a / FIRE_COLS);
  const ca = a % FIRE_COLS;
  const rb = Math.floor((e - 1) / FIRE_COLS);
  const cb = ((e - 1) % FIRE_COLS) + 1;
  if (ra === rb) return [{ r0: ra, r1: ra + 1, c0: ca, c1: cb }];
  if (ca > 0) {
    out.push({ r0: ra, r1: ra + 1, c0: ca, c1: FIRE_COLS });
    ra++;
  }
  let rEnd = rb + 1;
  if (cb < FIRE_COLS) {
    out.push({ r0: rb, r1: rb + 1, c0: 0, c1: cb });
    rEnd = rb;
  }
  if (ra < rEnd) out.push({ r0: ra, r1: rEnd, c0: 0, c1: FIRE_COLS });
  return out;
}

/** pc 點陣區的 y → layout */
const dotY = (L: FireChartLayout, y: number) =>
  L.dots.top + (y - AREA_TOP) * L.dots.scale;

/**
 * 點陣的整數像素格子（不含 1 → 2 的整組橫移 groupDx；單位都是裝置像素）。
 * #131（1223 設計回饋「上下左右都等距、有摩爾紋」）：點距 CELL × 縮放 ÷ px 通常不是整數，
 * 原本逐顆四捨五入，間距 2、3px 混在一起（dpr 1.5 時每 8 排就有一排黏在一起）。
 * 改成點距先取整數（gridPitch）、左右上下同一個值，每顆點都是「原點 + 第幾欄／排 × 點距」。
 * 整片寬度因此跟設計稿差一點（最多約 ±20%），所以以標籤中心（fireLabelX）水平置中、底邊貼齊點陣區底。
 * pitch：點距；n：點的邊長；left：第 0 欄左緣（相對 groupDx）；bottom：第 0 排下緣；
 * alpha：點的透明度。點距不到 2px（桌機視窗拉窄到 mob、dpr 1～1.5）放不下「點＋1px 間距」，只能整片填滿，
 * 改用點的覆蓋率（點 / 點距）² ≈ 0.33 當透明度，看起來是均勻的灰，不會是一塊亮白或一條條的摩爾紋。
 */
export interface FireGrid {
  pitch: number;
  n: number;
  left: number;
  bottom: number;
  alpha: number;
}

export function fireGrid(L: FireChartLayout, px: number): FireGrid {
  const k = L.dots.scale;
  const pitch = gridPitch((CELL * k) / px, FIRE_MAX_GROW);
  const n = gridDot(pitch, FIRE_DOT / CELL);
  const w = (FIRE_COLS - 1) * pitch + n;
  return {
    pitch,
    n,
    left: Math.round((FIRE_W * k) / 2 / px - w / 2),
    bottom: Math.round(dotY(L, AREA_BOTTOM) / px),
    alpha: pitch === 1 ? (FIRE_DOT / CELL) ** 2 : 1,
  };
}

/** 第 i 顆點的左上角（裝置像素，相對 groupDx） */
export const fireGridAt = (g: FireGrid, i: number) => ({
  x: g.left + (i % FIRE_COLS) * g.pitch,
  y: g.bottom - g.n - Math.floor(i / FIRE_COLS) * g.pitch,
});

/**
 * 點陣在裝置像素上的位置（不含 1 → 2 的整組橫移 groupDx）：照 fireGrid 的整數像素格子。
 * 第 i 顆畫在離屏 canvas 的 (dx[i], dy[i])、n × n；離屏 canvas 的左上角對到主畫布的
 * (round(groupDx / px) + x0, y0)。
 */
export interface FireFieldGeometry {
  layout: FireChartLayout;
  px: number;
  /** 點的邊長（裝置像素） */
  n: number;
  x0: number;
  y0: number;
  w: number;
  h: number;
  dx: Int32Array;
  dy: Int32Array;
}

export function fireFieldGeometry(
  L: FireChartLayout,
  dots: FireDots,
  px: number,
): FireFieldGeometry {
  const grid = fireGrid(L, px);
  const len = dots.x.length;
  const ax = new Int32Array(len);
  const ay = new Int32Array(len);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < len; i++) {
    const { x: vx, y: vy } = fireGridAt(grid, i);
    ax[i] = vx;
    ay[i] = vy;
    minX = Math.min(minX, vx);
    minY = Math.min(minY, vy);
    maxX = Math.max(maxX, vx);
    maxY = Math.max(maxY, vy);
  }
  for (let i = 0; i < len; i++) {
    ax[i] = ax[i]! - minX;
    ay[i] = ay[i]! - minY;
  }
  const n = grid.n;
  return {
    layout: L,
    px,
    n,
    x0: minX,
    y0: minY,
    w: maxX - minX + n,
    h: maxY - minY + n,
    dx: ax,
    dy: ay,
  };
}

/** DotRect 在離屏 canvas 上的範圍（裝置像素）：剛好包住範圍內每顆點 */
export function dotRectBox(g: FireFieldGeometry, _dots: FireDots, r: DotRect) {
  // x 只看欄、y 只看排；取範圍內的點（一定存在）來換算
  const left = r.r0 * FIRE_COLS + r.c0;
  const right = r.r0 * FIRE_COLS + r.c1 - 1;
  const top = (r.r1 - 1) * FIRE_COLS + r.c0; // 排由下往上數，最上面一排 y 最小
  const x = g.dx[left]!;
  const y = g.dy[top]!;
  return {
    x,
    y,
    w: g.dx[right]! + g.n - x,
    h: g.dy[left]! + g.n - y,
  };
}

export interface FireField extends FireFieldGeometry {
  canvas: HTMLCanvasElement;
}

/** 把整片點陣（不含 dots.keep）畫進離屏 canvas；拿不到 2d context 時回傳 null（改回逐顆畫） */
export function createFireField(
  L: FireChartLayout,
  dots: FireDots,
  px: number,
  createCanvas: () => HTMLCanvasElement,
): FireField | null {
  const g = fireFieldGeometry(L, dots, px);
  const canvas = createCanvas();
  canvas.width = g.w;
  canvas.height = g.h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = COLOR.fire;
  ctx.beginPath();
  for (let i = 0; i < dots.x.length; i++) {
    if (i === dots.keep) continue;
    ctx.rect(g.dx[i]!, g.dy[i]!, g.n, g.n);
  }
  ctx.fill();
  return { ...g, canvas };
}

/** 殉職點第 i 顆（0 起算，由下而上、每列由左而右）的左上角 */
export function deathDot(i: number, groupX: number) {
  const row = Math.floor(i / DEATH_PER_ROW);
  const col = i % DEATH_PER_ROW;
  return {
    x: groupX + DEATH_INSET + col * DEATH_PITCH,
    y: AREA_BOTTOM - DEATH_DOT - row * DEATH_PITCH,
  };
}

// ── 每個捲動位置的畫面狀態 ──
export interface FireChartState {
  /** 1 → 2 的進度（點的增減、置中、數字） */
  shrink: number;
  /** → 3 依序消失的進度 */
  collapse: number;
  /** 收完之後左下白點放大的進度 */
  enlarge: number;
  align: number;
  /** 長出來的位置：0 → YEARS.length */
  grow: number;
  /** 設計稿 1、2 的文字 */
  compareOpacity: number;
  /** 設計稿 5 的圖表框 */
  chartOpacity: number;
  /** 整個舞台：頭尾原地淡入、淡出 */
  stageOpacity: number;
}

export function stateAt(p: number): FireChartState {
  const collapse = phase(p, "collapse");
  const align = phase(p, "align");
  const grow = phase(p, "grow");
  return {
    shrink: phase(p, "shrink"),
    collapse,
    enlarge: phase(p, "enlarge"),
    align,
    grow: grow * YEARS.length,
    compareOpacity: 1 - clamp01(collapse / 0.4),
    // 設計稿 4 的框是半透明，長出來時才變實；等點齊左（align 前半）之後才淡入，橘點橫移時不壓到註解
    chartOpacity:
      clamp01((align - 0.5) / 0.5) * 0.35 + clamp01(grow / 0.3) * 0.65,
    stageOpacity: phase(p, "enter") * (1 - phase(p, "exit")),
  };
}

/** 1 → 2 數字跟著點數跳：火災 = 還在的點數；殉職 = 已長出的點數 */
export function countsAt(dots: FireDots, shrink: number) {
  const [before, after] = PERIODS;
  return {
    fires: before.fires - Math.round(dots.removed * shrink),
    deaths: Math.round(
      lerp(before.deaths, after.deaths, clamp01((shrink - 0.2) / 0.8)),
    ),
  };
}

// ── 畫（Canvas，設計 px）──
/**
 * px：一個裝置像素等於幾個設計 px。火災點對齊整數像素，避免反鋸齒糊成一片、顏色變暗。
 * field：同一個 layout、px 的點陣快取（createFireField）；沒給或對不上時逐顆畫。
 * ctx 的 transform 要是「裝置像素 × 1/px」（快取那段會暫時切回裝置像素來貼）。
 */
export function drawFireChart(
  ctx: CanvasRenderingContext2D,
  L: FireChartLayout,
  dots: FireDots,
  s: FireChartState,
  px = 1,
  field: FireField | null = null,
) {
  const k = L.dots.scale;
  /** pc 點陣區的 y → layout */
  const dy = (y: number) => dotY(L, y);
  // 火災點一律照整數像素格子畫（fireGrid），跟快取貼上的位置一樣
  const grid = fireGrid(L, px);
  const dotSize = grid.n * px;
  const [c0, c1] = L.compare;
  const groupDx = lerp(c0.fireX, c1.fireX, smooth(s.shrink));
  /** 整組橫移也對齊整數像素，點才不會糊 */
  const gx = Math.round(groupDx / px);
  const shown = firesShown(
    dots,
    Math.round(dots.removed * s.shrink),
    Math.round((dots.survivors - 1) * s.collapse),
  );
  const beforeAlign = s.align === 0 && s.grow === 0;

  // 火災點（最後那一顆另外畫）：有快取就用幾個矩形 clip 後整片貼上
  if (s.collapse < 1 && field && field.layout === L && field.px === px) {
    const rects = visibleDotRects(dots, shown);
    if (rects.length) {
      const ox = gx + field.x0;
      const oy = field.y0;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.beginPath();
      for (const r of rects) {
        const b = dotRectBox(field, dots, r);
        ctx.rect(ox + b.x, oy + b.y, b.w, b.h);
      }
      ctx.clip();
      ctx.globalAlpha = grid.alpha;
      ctx.drawImage(field.canvas, ox, oy);
      ctx.restore();
    }
  } else if (s.collapse < 1) {
    ctx.fillStyle = COLOR.fire;
    ctx.beginPath();
    for (let i = 0; i < shown; i++) {
      if (i === dots.keep) continue;
      const d = fireGridAt(grid, i);
      ctx.rect((gx + d.x) * px, d.y * px, dotSize, dotSize);
    }
    ctx.globalAlpha = grid.alpha;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // 兩顆主角點的位置：→3 原地、→4 先齊左再上下對位（火災主角點從格子上實際畫的位置出發）
  const keep = fireGridAt(grid, dots.keep);
  const keepX = (gx + keep.x) * px + dotSize / 2;
  const keepY = keep.y * px + dotSize / 2;
  const deathGroupX = lerp(c0.deathX, c1.deathX, smooth(s.shrink));
  const death0 = deathDot(0, 0);
  const d0x = deathGroupX + (death0.x + DEATH_DOT / 2) * k;
  const d0y = dy(death0.y + DEATH_DOT / 2);
  const fireTarget = {
    x: L.chart.x + lineX(0),
    y: L.chart.y + fireY(FIRES[0]!),
  };
  const deathTarget = {
    x: L.chart.x + barX(0) + CHART.barW / 2,
    y: L.chart.y + CHART.base - DEATH_DOT / 2,
  };
  const ax = smooth(clamp01(s.align / 0.5));
  const ay = smooth(clamp01((s.align - 0.5) / 0.5));
  // 長出來時兩顆點退場（白點併入折線、橘點併入第一根長條）
  const heroFade = 1 - clamp01(s.grow / 1.2);

  if (heroFade > 0) {
    ctx.globalAlpha = heroFade;
    // 殉職點：1 → 2 往上長，→3 由上往下收到剩第一顆
    const [before, after] = PERIODS;
    const shown = Math.ceil(lerp(after.deaths, 1, s.collapse));
    ctx.fillStyle = COLOR.death;
    for (let i = 0; i < after.deaths; i++) {
      let scale = 1;
      if (i >= before.deaths)
        scale = clamp01(
          (s.shrink - 0.2) * (after.deaths - before.deaths) * 1.25 -
            (i - before.deaths),
        );
      if (i >= shown) scale = 0;
      // 對位開始後第一顆改由下面的主角點畫
      if ((i === 0 && !beforeAlign) || scale <= 0) continue;
      const d = deathDot(i, 0);
      ctx.beginPath();
      ctx.arc(
        deathGroupX + (d.x + DEATH_DOT / 2) * k,
        dy(d.y + DEATH_DOT / 2),
        (DEATH_DOT / 2) * k * scale,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    // 第一顆殉職點（主角）
    if (!beforeAlign) {
      ctx.beginPath();
      // mob 點陣縮過：對位時半徑一起長回圖表上的大小
      ctx.arc(
        lerp(d0x, deathTarget.x, ax),
        lerp(d0y, deathTarget.y, ay),
        (DEATH_DOT / 2) * lerp(k, 1, ax),
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    // 火災主角點：其他點收完之後才從 1px 長成 10px
    const r = lerp(dotSize / 2, 5, smooth(s.enlarge));
    ctx.fillStyle = COLOR.fire;
    ctx.beginPath();
    if (r < 1)
      ctx.rect((gx + keep.x) * px, keep.y * px, dotSize, dotSize);
    else
      ctx.arc(
        lerp(keepX, fireTarget.x, ax),
        lerp(keepY, fireTarget.y, ay),
        r,
        0,
        Math.PI * 2,
      );
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  if (s.align <= 0) return;

  // 長條：第 i 根在 grow 走到 i～i+1 時長滿
  ctx.save();
  ctx.translate(L.chart.x - chartPan(L, s.grow), L.chart.y);
  ctx.fillStyle = COLOR.death;
  ctx.globalAlpha = lerp(0.3, 1, clamp01(s.grow / 1.5));
  DEATHS.forEach((v, i) => {
    const f = clamp01(s.grow - i);
    if (!v || f <= 0) return;
    const h = deathH(v) * smooth(f);
    ctx.fillRect(barX(i), CHART.base - h, CHART.barW, h);
  });
  ctx.globalAlpha = 1;

  // 折線：畫到 grow 的位置（含半段）
  const tip = Math.min(s.grow, FIRES.length - 1);
  if (tip > 0) {
    ctx.strokeStyle = COLOR.line;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(lineX(0), fireY(FIRES[0]!));
    const full = Math.floor(tip);
    for (let i = 1; i <= full; i++) ctx.lineTo(lineX(i), fireY(FIRES[i]!));
    const frac = tip - full;
    if (frac > 0 && full + 1 < FIRES.length) {
      ctx.lineTo(
        lerp(lineX(full), lineX(full + 1), frac),
        lerp(fireY(FIRES[full]!), fireY(FIRES[full + 1]!), frac),
      );
    }
    ctx.stroke();
  }
  ctx.restore();
}
