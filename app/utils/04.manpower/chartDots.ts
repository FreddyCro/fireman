// 04 各國消防員服務比：圓點動畫的版面計算（純函式，ManpowerChart.vue 用 Canvas 畫）。
// 每顆點有固定身分（國家＋序號），四個 stage 各有一組位置，捲動時在相鄰 stage 之間內插：
//   0 一位民眾：日本第 0 顆是大白點，其餘點藏在它身上
//   1 日本：大白點先移到日本方塊左下第一格、邊移邊縮成一般格點；到位後其餘 723 顆（＋台灣白底 724 顆）才從那一格
//     展開、長到方塊各格（一列 30 點）。兩段的分界是 SCROLL_TIMING.manpower.chartIntroSplit（1223 設計回饋）
//   2 日本 vs 台灣：日本方塊左移；台灣前 724 顆（白）從日本方塊複製滑到右邊；滑到位後 556 顆橘點才從上方 40px 淡入落下疊上去
//     （分界 SCROLL_TIMING.manpower.chartCompareSplit，1223 設計回饋）
//   兩次拆段都是前段 easeInOut、後段 easeOut：前段停穩後，後段一開始就看得到在動，中間不會空等
//   3 五國長條：全部重排成一列 10 點的長條、點變小；台灣整條轉成橘色（1210 設計回饋）；南韓、美國、新加坡從底部往上長出。
//     長條點數四捨五入到整列（barCount），頂端是平的矩形：多的點在轉場中縮小消失、不夠的補點從底部一起長出（數字標籤仍顯示實際值）
// 設計師回饋：轉場不要扭動的感覺，直接位移——所有點同時出發、沿直線移到下一個位置（不錯開起跑時間）。
// 例外是拆兩段的轉場：stage 0 → 1 大白點先走（introPhase）、stage 1 → 2 橘點後走（comparePhase）；同一段裡的點仍然同時出發。
import { COUNTRIES, COMPARE } from './staffing';
import type { CountryId } from './staffing';
import { snapPitch } from '../chart-grid';
import { ORANGE } from '../constants';
import { SCROLL_TIMING } from '../scroll-timing';

export const STAGES = 4;

/** 版面幾何（CSS px），由元件量測容器後傳入 */
export interface ChartGeom {
  w: number;
  h: number;
  wide: boolean; // tablet 以上
  /** 標題底部 y（量 HTML；英文標題在手機會換兩行） */
  titleBottom: number;
  /** stage 0 大白點圓心（量 HTML 佔位元素） */
  introX: number;
  introY: number;
  /** Canvas 的 dpr（點距取它的整數倍，見 snapPitch；沒給當 1） */
  dpr?: number;
}

/** 每顆點在某 stage 的狀態：x, y, 半徑, 透明度, 橘色比例（0 白 → 1 橘） */
export interface DotStates {
  x: Float32Array;
  y: Float32Array;
  r: Float32Array;
  a: Float32Array;
  c: Float32Array;
}

export interface ChartLayout {
  n: number;
  stages: DotStates[]; // 0..3
  /** 各國標籤中心 x（每個 stage）與標籤頂端 y */
  labelX: Record<CountryId, number[]>;
  labelTop: number;
  /** stage 2 台灣橘點頂端（+77% 放在它上方） */
  diffY: number;
  baseline: number;
  /** stage 3 每條長條佔的寬度（長條標籤字級依它封頂） */
  slotW: number;
  /** stage 3 第一條長條（日本）最左一欄點的左緣；「單位：人」註記靠它對齊 */
  barLeft: number;
  /** stage 0 大白點（日本第 0 顆）在點清單裡的序號：stage 0 → 1 它先走，其他點後走 */
  big: number;
  /** 每顆點的分組（DOT_GROUP）：拆兩段的轉場依分組決定走前段還是後段 */
  group: Uint8Array;
}

/** 點的分組：big 大白點（stage 0 → 1 走前段）、orange 台灣橘點（stage 1 → 2 走後段）、其他 normal */
export const DOT_GROUP = { normal: 0, big: 1, orange: 2 } as const;

const BLOCK_COLS = 30;
const BAR_COLS = 10;
const DOT_RATIO = 0.34; // 半徑／點距
const INTRO_R = 27; // 設計稿 54×54

/** 版面常數：mob ／ tablet 以上（對應 ManpowerChart.scss 的字級與行高） */
const metrics = (wide: boolean) => ({
  bigLabel: wide ? 60 + 80 : 40 + 56, // 國名＋大數字
  barLabel: wide ? 60 + 50 + 12 : 32 + 37 + 12, // 國名＋數字＋間距（mob 長條字 20／32）
  diff: wide ? 60 : 36, // +77%
  bottom: wide ? 56 : 48, // 長條下方留給「單位：人」
  maxPitch: wide ? 7 : 5,
  maxBarPitch: wide ? 3 : 2.4,
  pairGap: wide ? 60 : 24,
  barSide: wide ? 30 : 0,
});

const country = (id: CountryId) => COUNTRIES.find((c) => c.id === id)!;

/** stage 3 長條的點數：四捨五入到整列，長條頂端是平的（日本 724 → 720、南韓 766 → 770、美國 926 → 930、新加坡 933 → 930、台灣 1280 不變） */
export const barCount = (perFirefighter: number) => Math.round(perFirefighter / BAR_COLS) * BAR_COLS;

/**
 * 點的格位：count 顆排成 cols 欄、由左往右、由下往上；每排都排滿，最上面不滿一列的靠左
 * （#131 設計回饋：同 02、03 圖表，原本靠右）。回傳第 i 顆相對「方塊底部中心」的偏移（單位：格）
 */
function cell(i: number, _count: number, cols: number): [number, number] {
  return [(i % cols) - (cols - 1) / 2, Math.floor(i / cols) + 0.5];
}

export function buildLayout(g: ChartGeom): ChartLayout {
  const m = metrics(g.wide);
  const jp = country(COMPARE.from);
  const tw = country(COMPARE.to);
  const baseline = g.h - m.bottom;
  const labelTop = g.titleBottom + (g.wide ? 10 : 6);

  // 點距：塞得下最高的那疊（stage 2 台灣 1280 顆 → 43 列；stage 3 台灣長條 128 列）。
  // 再取裝置像素的整數倍（#131 1223 設計回饋「上下左右都等距、有摩爾紋」：dpr 1.5 時 7px = 10.5 裝置像素，
  // 圓點的反鋸齒一顆偏左一顆偏右，間距看起來 10、11 交錯）。整數倍之後同一方塊、同一長條的點落在同一個次像素位置
  const dpr = g.dpr ?? 1;
  const twRows = Math.ceil(tw.perFirefighter / BLOCK_COLS);
  const pitch = snapPitch(Math.min(m.maxPitch, (baseline - labelTop - m.bigLabel - m.diff - 8) / twRows), dpr, 2);
  const barRows = Math.ceil(tw.perFirefighter / BAR_COLS);
  const barPitch = snapPitch(Math.min(m.maxBarPitch, (baseline - labelTop - m.barLabel - 8) / barRows), dpr, 1.2);

  // 各國在各 stage 的方塊中心 x
  const blockW = BLOCK_COLS * pitch;
  const pairJp = g.w / 2 - m.pairGap / 2 - blockW / 2;
  const pairTw = g.w / 2 + m.pairGap / 2 + blockW / 2;
  const slotW = (g.w - m.barSide * 2) / COUNTRIES.length;
  const slotX = (id: CountryId) => m.barSide + slotW * (COUNTRIES.findIndex((c) => c.id === id) + 0.5);

  const labelX = {} as Record<CountryId, number[]>;
  for (const c of COUNTRIES) {
    const s3 = slotX(c.id);
    labelX[c.id] =
      c.id === jp.id ? [g.w / 2, g.w / 2, pairJp, s3] : c.id === tw.id ? [pairTw, pairTw, pairTw, s3] : [s3, s3, s3, s3];
  }

  // 點的清單：依 COUNTRIES 順序，每國 max(實際人數, 長條點數) 顆；超過實際人數的是長條補點（只在 stage 3 出現）
  const owners: { id: CountryId; i: number; count: number; bar: number }[] = [];
  for (const c of COUNTRIES) {
    const bar = barCount(c.perFirefighter);
    for (let i = 0; i < Math.max(c.perFirefighter, bar); i++) owners.push({ id: c.id, i, count: c.perFirefighter, bar });
  }
  const n = owners.length;

  const mk = (): DotStates => ({
    x: new Float32Array(n),
    y: new Float32Array(n),
    r: new Float32Array(n),
    a: new Float32Array(n),
    c: new Float32Array(n),
  });
  const stages = [mk(), mk(), mk(), mk()];

  const set = (s: DotStates, k: number, x: number, y: number, r: number, a: number, c: number) => {
    s.x[k] = x;
    s.y[k] = y;
    s.r[k] = r;
    s.a[k] = a;
    s.c[k] = c;
  };
  const blockPos = (cx: number, i: number, count: number, cols: number, p: number): [number, number] => {
    const [dx, dy] = cell(i, count, cols);
    return [cx + dx * p, baseline - dy * p];
  };

  const r1 = pitch * DOT_RATIO;
  const r3 = barPitch * DOT_RATIO;
  const jpCount = jp.perFirefighter;
  // 日本方塊左下第一格：大白點落腳處，其他點從這裡展開
  const [cornerX, cornerY] = blockPos(g.w / 2, 0, jpCount, BLOCK_COLS, pitch);
  let big = 0;
  const group = new Uint8Array(n);

  owners.forEach(({ id, i, count, bar }, k) => {
    // 長條是 bar 顆的滿矩形；超出 bar 的點縮進長條頂端消失
    const extra = i >= bar;
    const [bx, by] = blockPos(slotX(id), Math.min(i, bar - 1), bar, BAR_COLS, barPitch);
    const s3r = extra ? 0 : r3;
    const s3a = extra ? 0 : 1;
    const isTwTop = id === tw.id && i >= jpCount && i < count; // 台灣多出來的橘點
    // stage 3 台灣整條橘色（白底在重排成長條的同時轉橘），其他國家白色
    const s3c = id === tw.id ? 1 : 0;

    if (i >= count) {
      // 長條補點：stage 3 才從長條底部長出
      set(stages[0]!, k, bx, baseline, 0, 0, 0);
      set(stages[1]!, k, bx, baseline, 0, 0, 0);
      set(stages[2]!, k, bx, baseline, 0, 0, 0);
      set(stages[3]!, k, bx, by, r3, 1, s3c);
    } else if (id === jp.id || (id === tw.id && i < jpCount)) {
      // 日本，以及台灣的白底（stage 0、1 與日本同位置，stage 2 才滑開）
      const [x1, y1] = blockPos(g.w / 2, i, jpCount, BLOCK_COLS, pitch);
      const isBig = id === jp.id && i === 0;
      if (isBig) {
        big = k;
        group[k] = DOT_GROUP.big;
      }
      // 大白點從 stage 0 佔位出發；其他點藏在左下第一格（大白點到位後才從那裡長出來）
      if (isBig) set(stages[0]!, k, g.introX, g.introY, INTRO_R, 1, 0);
      else set(stages[0]!, k, cornerX, cornerY, 0, 0, 0);
      set(stages[1]!, k, x1, y1, r1, 1, 0);
      const [x2, y2] =
        id === jp.id ? blockPos(pairJp, i, jpCount, BLOCK_COLS, pitch) : blockPos(pairTw, i, tw.perFirefighter, BLOCK_COLS, pitch);
      set(stages[2]!, k, x2, y2, r1, 1, 0);
      set(stages[3]!, k, bx, by, s3r, s3a, s3c);
    } else if (isTwTop) {
      // 台灣橘點：stage 2 從上方落下（台灣白底到位後才走，見 comparePhase）
      group[k] = DOT_GROUP.orange;
      const [x2, y2] = blockPos(pairTw, i, tw.perFirefighter, BLOCK_COLS, pitch);
      set(stages[0]!, k, x2, y2 - 40, r1, 0, 1);
      set(stages[1]!, k, x2, y2 - 40, r1, 0, 1);
      set(stages[2]!, k, x2, y2, r1, 1, 1);
      set(stages[3]!, k, bx, by, s3r, s3a, 1);
    } else {
      // 南韓、美國、新加坡：stage 3 才從長條底部長出
      set(stages[0]!, k, bx, baseline, 0, 0, 0);
      set(stages[1]!, k, bx, baseline, 0, 0, 0);
      set(stages[2]!, k, bx, baseline, 0, 0, 0);
      set(stages[3]!, k, bx, by, s3r, s3a, 0);
    }
  });

  const twTopRows = Math.ceil(tw.perFirefighter / BLOCK_COLS);
  const barLeft = slotX(COUNTRIES[0]!.id) - ((BAR_COLS - 1) / 2) * barPitch - r3;
  return { n, stages, labelX, labelTop, diffY: baseline - twTopRows * pitch, baseline, slotW, barLeft, big, group };
}

/** 捲動進度 → 連續的 stage 位置（0～3）：每段前 55% 是轉場、後面停住 */
export function stagePos(progress: number): number {
  const seg = Math.min(Math.floor(progress * STAGES), STAGES - 1);
  if (seg === 0) return 0;
  const local = progress * STAGES - seg;
  return seg - 1 + Math.min(local / SCROLL_TIMING.manpower.chartMoveRatio, 1);
}

/** easeInOutCubic：一般轉場、拆兩段的前段 */
export const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
/** easeOutCubic：拆兩段的後段，一開始就有速度，前段停穩後馬上看得到在動 */
export const easeOut = (t: number) => 1 - (1 - t) ** 3;
const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1);

/**
 * stage 0 → 1 的兩段進度（線性 0～1，pos ≥ 1 時都是 1）：
 * travel 大白點移到角落（pos 0 → SPLIT），grow 其他點長出來、日本數字跳動（SPLIT → 1）
 */
export function introPhase(pos: number): { travel: number; grow: number } {
  const split = SCROLL_TIMING.manpower.chartIntroSplit;
  return { travel: clamp01(pos / split), grow: clamp01((pos - split) / (1 - split)) };
}

/**
 * stage 1 → 2 的兩段進度（線性 0～1，pos ≤ 1 時都是 0、pos ≥ 2 時都是 1）：
 * slide 日本方塊、台灣白底滑到位（pos 1 → 1+S），fall 橘點淡入落下、台灣數字跳動（1+S → 2）
 */
export function comparePhase(pos: number): { slide: number; fall: number } {
  const split = SCROLL_TIMING.manpower.chartCompareSplit;
  const t = pos - 1;
  // t ≥ split 直接給 1：pos − 1 有浮點誤差（1.45 − 1 ≠ 0.45），分界點上白點要剛好停在 stage 2
  return { slide: t >= split - 1e-9 ? 1 : clamp01(t / split), fall: clamp01((t - split) / (1 - split)) };
}

/** 大數字：日本 1 → 724（跟著小點長出來）、台灣 724 → 1280（跟著橘點落下），與點用同一條曲線 */
export function chartCounts(pos: number): { jp: number; tw: number } {
  const jp = COUNTRIES.find((c) => c.id === COMPARE.from)!.perFirefighter;
  const tw = COUNTRIES.find((c) => c.id === COMPARE.to)!.perFirefighter;
  return {
    jp: Math.round(1 + (jp - 1) * easeOut(introPhase(pos).grow)),
    tw: Math.round(jp + (tw - jp) * easeOut(comparePhase(pos).fall)),
  };
}

/** 單顆點的狀態 */
export interface DotState {
  x: number;
  y: number;
  r: number;
  a: number;
  c: number;
}

function lerpDot(A: DotStates, B: DotStates, i: number, tt: number, out: DotState): DotState {
  out.x = A.x[i]! + (B.x[i]! - A.x[i]!) * tt;
  out.y = A.y[i]! + (B.y[i]! - A.y[i]!) * tt;
  out.r = A.r[i]! + (B.r[i]! - A.r[i]!) * tt;
  out.a = A.a[i]! + (B.a[i]! - A.a[i]!) * tt;
  out.c = A.c[i]! + (B.c[i]! - A.c[i]!) * tt;
  return out;
}

/**
 * 兩個相鄰 stage 之間的緩動進度，依分組（DOT_GROUP 為索引）：
 * stage 0 → 1 大白點走前段（travel，easeInOut）、其他點走後段（grow，easeOut）；
 * stage 1 → 2 橘點走後段（fall，easeOut）、其他點走前段（slide，easeInOut）；stage 2 → 3 所有點共用同一個進度
 */
function stageEase(pos: number): { k: number; tt: [number, number, number] } {
  const k = Math.min(Math.floor(pos), STAGES - 2);
  if (k === 0) {
    const { travel, grow } = introPhase(pos);
    const g = easeOut(grow);
    return { k, tt: [g, ease(travel), g] };
  }
  if (k === 1) {
    const { slide, fall } = comparePhase(pos);
    const s = ease(slide);
    return { k, tt: [s, s, easeOut(fall)] };
  }
  const t = ease(pos - k);
  return { k, tt: [t, t, t] };
}

/** 第 i 顆點在 pos 的狀態（寫進 out）；drawDots 用同一套規則 */
export function dotAt(L: ChartLayout, pos: number, i: number, out: DotState): DotState {
  const { k, tt } = stageEase(pos);
  return lerpDot(L.stages[k]!, L.stages[k + 1]!, i, tt[L.group[i]!]!, out);
}

const WHITE = [255, 255, 255];
// 主視覺橘拆成 RGB，跟白色依 c 值混色
const ORANGE_RGB = [1, 3, 5].map((i) => parseInt(ORANGE.slice(i, i + 2), 16));

/** 畫一格：pos 是連續 stage 位置 */
export function drawDots(ctx: CanvasRenderingContext2D, L: ChartLayout, pos: number) {
  // 同一組的點共用同一個進度：整群一起位移，不會因為起跑時間不同而扭動（拆兩段的分組見 stageEase）
  const { k, tt } = stageEase(pos);
  const A = L.stages[k]!;
  const B = L.stages[k + 1]!;

  // 依顏色＋透明度分桶，一桶一個 Path2D，減少 fillStyle 切換
  const buckets = new Map<string, Path2D>();
  const d: DotState = { x: 0, y: 0, r: 0, a: 0, c: 0 };
  for (let i = 0; i < L.n; i++) {
    const { x, y, r, a, c } = lerpDot(A, B, i, tt[L.group[i]!]!, d);
    if (r < 0.2 || a < 0.02) continue;
    const key = `${Math.round(c * 10)}|${Math.round(a * 10)}`;
    let p = buckets.get(key);
    if (!p) buckets.set(key, (p = new Path2D()));
    p.moveTo(x + r, y);
    p.arc(x, y, r, 0, Math.PI * 2);
  }
  for (const [key, p] of buckets) {
    const [cq, aq] = key.split('|').map(Number) as [number, number];
    const mix = WHITE.map((v, j) => Math.round(v + (ORANGE_RGB[j]! - v) * (cq / 10)));
    ctx.fillStyle = `rgba(${mix.join(',')},${aq / 10})`;
    ctx.fill(p);
  }
}

/** 標籤用：在兩個 stage 之間內插（與白點同一條緩動曲線；stage 1 → 2 日本標籤跟著方塊在前段滑完） */
export function lerpStage(values: number[], pos: number): number {
  const k = Math.min(Math.floor(pos), STAGES - 2);
  const t = k === 1 ? ease(comparePhase(pos).slide) : ease(pos - k);
  return values[k]! + (values[k + 1]! - values[k]!) * t;
}
