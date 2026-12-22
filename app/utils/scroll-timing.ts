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
     * 後段橘點才從上方淡入落下、台灣數字才跳到 1280（1223 設計回饋）。曲線同上
     */
    chartCompareSplit: 0.45,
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

/** ui/PinText、ui/BlurTitle 的預設值（props 預設只能引用 import 進來的值，所以先算好） */
export const PIN_TEXT_TRACK = pinFadeTrack(SCROLL_TIMING.pinText);
export const PIN_TITLE_TRACK = pinFadeTrack(SCROLL_TIMING.pinTitle);

/** IntersectionObserver 的 rootMargin：觸發區下緣縮到視窗高的 line 處 */
export const lineRootMargin = (line: number) => `0px 0px -${Math.round((1 - line) * 100)}% 0px`;
