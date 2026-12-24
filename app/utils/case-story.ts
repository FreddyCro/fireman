// 案例區（ui/CaseStory.vue）的版面資料型別：02 no-trapped、03 violation 的 cases.ts 共用。
// 版面（素材路徑、比例、疊字位置）中英文共用（英文不同的用各欄位的 en 覆蓋），放各 section 的 utils；文字放 locales，以 id 對應。
//
// 右欄由上到下排一串 item，捲到視窗中線的那個 media 是 active：
// ・doc（文件）：400 → 500 寬，並換成焦點圖（灰底只留螢光重點句）
// ・photo（照片）：400 → 500 寬，可疊文字與箭頭；reveal 的照片捲過一半才壓暗、出現疊字與箭頭（兩階段）
// ・steps（情境插圖）：固定寬，捲過它時依序換圖（a → b → c），可附溫度計
// ・heading（文件標題＋分隔線）、quote（粗體引述，只有 PC 稿有）不會 active

/** 位置的手機版覆蓋（設計稿 MOB 262 寬換算的百分比）；en 再覆蓋英文版 */
type MobPlace<T> = Partial<T> & { en?: Partial<T> };

/** 箭頭位置與大小（照片寬高的百分比） */
interface ArrowPlace {
  x: number;
  y: number;
  /** 箭頭寬度（照片寬的百分比） */
  w: number;
  /** 順時針旋轉角度（deg，以箭頭中心轉）；稿上箭頭有轉時才給 */
  r?: number;
}

/** 疊在照片上的元素，位置是照片寬高的百分比（設計稿 400 寬換算；pad 同 pc） */
export interface CaseOverlayArrow extends ArrowPlace {
  src: string;
  /** 英文版的位置（英文疊字較長，箭頭要讓開） */
  en?: Partial<ArrowPlace>;
  /** 手機版的位置（MOB 稿另排時才給） */
  mob?: MobPlace<ArrowPlace>;
}

interface TextPlace {
  x: number;
  y: number;
  /** fixed 疊字的換行寬（px，字級固定所以框寬也固定；照設計稿文字框寬，依載具換行位置不同時用） */
  wrap?: number;
}

export interface CaseOverlayText extends TextPlace {
  /**
   * 1223 稿的疊字：字級固定 px、不隨照片縮放（中文 pc/pad 20/32、mob 18/28，英文 18/26），
   * x、y 預設是文字塊的中心點（照片放大、縮小時文字留在箭頭之間，見 origin）；換行寫在文案的 \n
   */
  fixed?: boolean;
  /**
   * fixed 疊字以哪一點定位：預設 center（x、y 是文字塊中心）；
   * start ＝ 靠左對齊 x；pc/pad 的 y 是文字塊上緣（往下長），mob 的 y 是下方箭頭的上緣（文字塊停在它上方 11px、往上長）；
   * 換行照文案的 \n 與 wrap 寬
   */
  origin?: 'center' | 'start';
  /** 黑色粗體字（1223 稿照片 04，淺色天空上）：中文 Noto Sans TC Bold、英文 Noto Sans SemiBold；預設白字 */
  ink?: boolean;
  /** 英文版覆蓋的設定（英文較長要換行） */
  en?: Partial<Omit<CaseOverlayText, 'en' | 'mob'>>;
  /** 手機版的位置（MOB 稿另排時才給） */
  mob?: MobPlace<TextPlace>;
}

/** 疊字、箭頭依語系取版面：英文有給 en 就疊上去 */
export const forLocale = <T extends { en?: Partial<T> }>(o: T, locale: string): T =>
  locale === 'en' && o.en ? { ...o, ...o.en } : o;

/**
 * 疊字、箭頭依語系與載具取位置：pc（pad 同）＝ 原設定套 en；mob ＝ pc 的結果再套 mob、mob.en。
 * 沒有 mob 覆蓋時 mob 與 pc 相同。
 */
export function placeFor<T extends { en?: Partial<T>; mob?: MobPlace<T> }>(o: T, locale: string) {
  const pc = forLocale(o, locale);
  const { en: mobEn, ...mob } = o.mob ?? {};
  return { pc, mob: { ...pc, ...mob, ...(locale === 'en' ? mobEn : undefined) } as T };
}

export type CaseItem =
  | { kind: 'heading'; id: string }
  | { kind: 'quote'; id: string }
  | {
      kind: 'doc';
      id: string;
      src: string;
      /** CSS aspect-ratio，如 "400/410"（焦點圖同比例） */
      ratio: string;
      /** active 時換上的焦點圖（三載具共用） */
      focus: string;
      /**
       * 英文翻譯框的位置（% ，相對圖框），預設左右滿版、貼底（EN 稿 pc 版）。
       * paper：PNG 外圈有投影時，紙面的左右、底部內縮；框會再往投影多蓋 1px（見 CaseStory.vue）。
       * bottom：框底離圖框底，底部有重點句時往上避開（框往上長）。
       */
      translation?: { paper?: { x: number; bottom: number }; bottom?: number };
    }
  | {
      kind: 'photo';
      id: string;
      src: string;
      ratio: string;
      overlayText?: CaseOverlayText;
      arrows?: CaseOverlayArrow[];
      /**
       * 兩階段切換（1223 稿）：捲到照片一半前是原圖，過半才出現疊字、箭頭（同 steps 換圖的時機，見 stageCount）。
       * dim：第二階段疊上的黑色透明度（0–1），不給＝不壓暗
       */
      reveal?: { dim?: number };
      /** 英文版另用一張照片（英文疊字較長，設計師另外交件）；疊字、箭頭的百分比要照這張的比例換算 */
      en?: { src: string; ratio: string };
    }
  | {
      kind: 'steps';
      id: string;
      /** 依序切換的圖（同尺寸） */
      srcs: string[];
      /** 圖的 CSS aspect-ratio */
      ratio: string;
      /**
       * 溫度計（屏東）：每一步的漸層 [白色停在 %, 橘色停在 %]，
       * 設計稿 P01 白 64% / 橘 100%、P02 白 0% / 橘 64%（1209 起兩段；原 P03 白 0% / 橘 19% 已不用）
       */
      thermometer?: [number, number][];
    };

/** 單一案例的版面：中英文共用，文案在各 section 的 locales 以 id 對應 */
export interface CaseLayout {
  id: string;
  items: CaseItem[];
}

/** 會變 active 的 item */
export const isMedia = (it: CaseItem) => it.kind === 'doc' || it.kind === 'photo' || it.kind === 'steps';

/** 捲過時會換階段的 item 有幾個階段：steps 依圖數、兩階段照片（reveal）2，其他 1（不換） */
export const stageCount = (it: CaseItem) =>
  it.kind === 'steps' ? it.srcs.length : it.kind === 'photo' && it.reveal ? 2 : 1;

/** steps item 依捲動進度（0–1）取第幾張圖 */
export const stepAt = (progress: number, count: number) =>
  Math.min(count - 1, Math.max(0, Math.floor(progress * count)));
