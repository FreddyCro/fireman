// 捲動觸發的時間點：散在各段落、以「捲動距離」計的長度集中在這裡，調手感時優先改這裡。
// 單位：vh＝捲動距離（stable-vh，見 mixins.scss）；比例＝視窗高的比例（0＝頂、1＝底）。
// 盤點與各段落現況見 architecture/scroll-timing.md。
//
// 目前的值都是抽出前的原值（畫面不變），同類的值還不一致（如原地淡入 24／28vh）；
// 之後逐步收斂時，先改這裡、再對照 scroll-timing.md 的盤點表更新。

/** pin 段落「原地淡入 → 停留 → 原地淡出」的長度（vh）；跑道 = 一個畫面 + fade + hold + fade */
export interface PinFadeTiming {
  /** 淡入、淡出各自的捲動距離 */
  fadeVh: number;
  /** 完整顯示的捲動距離 */
  holdVh: number;
  /** 模糊到清晰：從跑道貼頂捲到這裡全清（有 blur 的段落才用到） */
  clearVh: number;
}

/**
 * pin 段落原地淡入、原地淡出的長度（vh）：PinText、大標、02 火災圖表進退場共用。
 * 第 3 步統一（原本 PinText 24、大標與 02 圖表 28）
 */
const PIN_FADE_VH = 28;

export const SCROLL_TIMING = {
  pinFadeVh: PIN_FADE_VH,
  /** ui/PinText：02 引言、段落之間的接續文字、03 接續文字 */
  pinText: { fadeVh: PIN_FADE_VH, holdVh: 72, clearVh: 54 } satisfies PinFadeTiming,
  /** ui/BlurTitle（pin 模式）：02、03、04 章節大標 */
  pinTitle: { fadeVh: PIN_FADE_VH, holdVh: 84, clearVh: 63 } satisfies PinFadeTiming,
  /**
   * 03、04 章節大標提前進場（1223 第 80 列「上面的文字走到畫面一半，章節標題動畫就可以開始出現」）：
   * 上一段內容的底緣往上捲到視窗這個比例時，大標就開始淡入、模糊變清楚（舞台跟著跑道從下方滑上來，貼頂後才 pin 住）。
   * 淡入、全清的捲動距離（fadeVh、clearVh）從新起點算、長度不變；停留、淡出、跑道長度不變。
   * 02 大標接在原地淡出的接續文字後面（__chain，中間沒有空白），不用。
   * 02 超哥引言（ui/PinText 的 enterEarly，1223 第 80 列追加：設計稿便條指在「3 搶救財物」後兩段與引言之間）也用同一條線。
   */
  titleEnterLine: 0.5,

  /** 02、03 火災圖表：時間軸權重 1 對應的捲動距離（各段權重見 utils/0x/fireChart.ts 的 PHASES） */
  fireChartUnitVh: 70,

  /** 04 分段跑道：每一段的捲動距離 */
  manpower: {
    /** 屏東地圖（PINGTUNG_BEATS 每格） */
    pingtungStepVh: 100,
    /** 小分隊插畫（SQUAD_BEATS 的 weight 1） */
    squadStepVh: 80,
    /** 人力長條圖（STAGES 每段） */
    chartStepVh: 80,
    /** 人力長條圖：每段前多少比例在移動，其餘停留 */
    chartMoveRatio: 0.55,
    /**
     * 人力長條圖 stage 0 → 1 的移動再拆兩段（比例，以移動那 55% 為 1）：前段大白點移到日本方塊左下第一格、縮成一般格點，
     * 後段其他點才從那一格展開長出來、日本數字才開始跳（1223 設計回饋）。前段 easeInOut、後段 easeOut（到位後馬上接著長）
     */
    chartIntroSplit: 0.45,
    /**
     * stage 1 → 2 同樣拆兩段：前段日本方塊、台灣白底滑到位（台灣標籤淡入、顯示 724），
     * 後段橘點才一顆顆、一排排由左到右出現（接在白底最上面那排後面）、台灣數字才跳到 1280（1223 設計回饋）。曲線同上
     */
    chartCompareSplit: 0.45,
    /**
     * stage 1 → 2 後段裡，橘點排完佔的比例（以後段為 1）；剩下的給「增加 77%」淡入——
     * 稿上規定橘點全部出現完才出現增減（1223 第 60 列）
     */
    chartFillEnd: 0.75,
  },

  /**
   * 「捲到畫面某條線」觸發的位置（視窗高比例）：
   * 案例區素材跨過這條線就放大（active）、steps 換圖，最後一張過線後開始淡出；結尾拼貼照片上緣過線才淡入
   */
  focusLine: 0.5,

  /** 元素可見比例到這裡才淡入（useReveal 的 threshold） */
  reveal: {
    /** 案例區左欄文字、殉職人數 */
    caseText: 0.3,
    /** 02 消防員最在意的事 */
    priorities: 0.5,
  },
} as const;

/** pin 跑道的長度與淡入淡出位置（跑道進度 0～1）；跑道 = 一個畫面（100）+ fade + hold + fade */
export function pinFadeTrack({ fadeVh, holdVh, clearVh }: PinFadeTiming) {
  const dist = fadeVh * 2 + holdVh;
  return {
    trackVh: 100 + dist,
    fadeInTo: fadeVh / dist,
    fadeOutAt: 1 - fadeVh / dist,
    clearAt: clearVh / dist,
  };
}

/**
 * pin 跑道提前開始（跑道上緣還在視窗 leadPx 處就開始，不等貼頂）時，原本以「貼頂 → 貼底」（distPx）計的進度要乘上的比例。
 * 從起點算的位置（淡入完成、全清）× k，長度（px）不變；從終點算的位置（淡出開始）用 1 − (1 − p) × k，位置不動。
 */
export function leadScale(leadPx: number, distPx: number) {
  const total = Math.max(0, leadPx) + distPx;
  return total > 0 ? distPx / total : 1;
}

/**
 * 提前進場的 lead（px）：上一段內容底緣捲到視窗 line 時，跑道上緣在視窗頂往下 viewportH × line ＋ gap 處
 * （gap＝上一段內容底緣到跑道上緣的距離）。負值夾成 0（＝貼頂才開始）
 */
export function enterLeadPx(viewportH: number, line: number, gapPx: number) {
  return Math.max(0, viewportH * line + gapPx);
}

/**
 * 元素「上一段內容」：往上找到第一個有前一個兄弟的祖先（含自己），取那個兄弟的最後一個子元素（沒有子元素就取它本身）。
 * 03、04 大標是 section 的第一個子元素 → 上一個 section 的最後一塊（02 圖集、03 訪談段落）；不含 section 的 padding。
 */
export function prevContentOf(el: Element): Element | null {
  let node: Element | null = el;
  while (node && !node.previousElementSibling) node = node.parentElement;
  const prev = node?.previousElementSibling ?? null;
  return prev?.lastElementChild ?? prev;
}

/**
 * enterEarly 的 lead（px），給 usePinFade／useScrollBlur 的 lead 用（ui/BlurTitle、ui/PinText 共用）：
 * 跑道上緣在視窗頂往下「視窗高 × line ＋ 上一段內容底緣到跑道的距離」時開始，也就是上一段內容底緣剛好捲到 line 那條線。
 * 找不到上一段內容回 0（＝貼頂才開始）。
 */
export function enterEarlyLeadPx(track: Element | null, viewportH: number, line: number = SCROLL_TIMING.titleEnterLine) {
  const prev = track && prevContentOf(track);
  if (!track || !prev) return 0;
  const gap = track.getBoundingClientRect().top - prev.getBoundingClientRect().bottom;
  return enterLeadPx(viewportH, line, gap);
}

/** ui/PinText、ui/BlurTitle 的預設值（props 預設只能引用 import 進來的值，所以先算好） */
export const PIN_TEXT_TRACK = pinFadeTrack(SCROLL_TIMING.pinText);
export const PIN_TITLE_TRACK = pinFadeTrack(SCROLL_TIMING.pinTitle);

/** IntersectionObserver 的 rootMargin：觸發區下緣縮到視窗高的 line 處 */
export const lineRootMargin = (line: number) => `0px 0px -${Math.round((1 - line) * 100)}% 0px`;
