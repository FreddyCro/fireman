// GA4 事件送出（單一出口）。載入端在 ~/utils/tracking.ts，本檔只負責「送」。
// 作法比照姊妹專案 udn-75 的 `app/utils/tracking-event.ts`。事件分兩類：
//
// 1. 通用事件（各 UDN 專題共用，參數只有 site）：
//    share_{facebook|line|twitter}、social_media_{facebook|instagram|youtube|line}、
//    footer_{vip|privacy|service}、logo、subscribe。
//    觸發靠 plugins/ga-delegate.client.ts 的事件委派：這些連結全是 common-components
//    產生的（或照它 markup 自製的 AppFooterBar），帶有 data-ga 屬性可供比對。
//
// 2. 本專題事件：click_menu、click_button、click_map（各元件的 @click 直接呼叫），
//    以及 section_view（plugins/ga-section-view.ts 的 v-ga-view 指令，或 useGaViewAt）。
//
// gtag() 由 utils/tracking.ts 注入的 inline script 宣告；它本身就是 dataLayer.push 的包裝，
// 送一次同時餵得到 GA4 與 GTM 容器端的 Custom Event 觸發條件。

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

/** GA4 自訂參數 */
export type GAParams = Record<string, string>;

/**
 * 站台代號（事件的 site 參數）。不做成參數：它是專題身份，一個 build 只會有一個值。
 * ⚠️ udn-75 用的是事件表指定的 'udn75'；本專題的值待事件表確認。
 */
export const GA_SITE = 'fireman';

/**
 * 送一筆 GA4 事件。SSR 與「gtag 還沒到位」一律靜默跳過 ——
 * 追蹤碼是外部資源，被擋掉或載入失敗時不該讓互動流程噴錯。
 */
export function sendGA(action: string, params: GAParams = {}) {
  if (!import.meta.client || typeof window.gtag !== 'function') return;
  window.gtag('event', action, params);
}

// ── 連結 → 事件的對照 ───────────────────────────────────────────────────────

/** common-components 的 data-ga → 事件名稱。top / bottom 兩份分享鈕對到同一個事件 */
const DATA_GA_EVENTS: Record<string, string> = {
  'share-facebook-top': 'share_facebook',
  'share-facebook-bottom': 'share_facebook',
  'share-line-top': 'share_line',
  'share-line-bottom': 'share_line',
  'share-twitter-top': 'share_twitter',
  'share-twitter-bottom': 'share_twitter',
  'udn-facebook': 'social_media_facebook',
  'udn-instagram': 'social_media_instagram',
  'udn-youtube': 'social_media_youtube',
  'udn-line': 'social_media_line',
  'udn-logo': 'logo',
  // udn-75 用自製 header，沒有這顆鈕；事件名稱是本專題比照其他通用事件訂的
  'subscribe-top': 'subscribe',
};

/**
 * 頁尾站台連結（數位版／隱私政策／服務協議）沒有 data-ga，只能比 href。
 * ⚠️ 只在 .nmd-footer__nav 之內比：'vip.udn.com' 這個特徵也會出現在頁首 logo、
 *    訂閱鈕或內文連結上，不限定容器就會混在一起。
 */
const FOOTER_LINKS: Array<[needle: string, action: string]> = [
  ['udn_privacy', 'footer_privacy'],
  ['members/service', 'footer_service'],
  ['vip.udn.com', 'footer_vip'],
];

export interface LinkInfo {
  /** 連結的 data-ga 屬性 */
  ga?: string | null;
  href?: string | null;
  /** 連結是否在頁尾站台連結列（.nmd-footer__nav）之內 */
  inFooterNav?: boolean;
}

/** 依連結特徵決定要送的事件；不需追蹤的連結回傳 null。純函式，委派端與測試共用 */
export function resolveLinkEvent(link: LinkInfo): { action: string; params: GAParams } | null {
  let action: string | undefined;

  if (link.inFooterNav) {
    const href = link.href ?? '';
    action = FOOTER_LINKS.find(([needle]) => href.includes(needle))?.[1];
  } else if (link.ga) {
    action = DATA_GA_EVENTS[link.ga];
  }

  return action ? { action, params: { site: GA_SITE } } : null;
}

// ── section_view ────────────────────────────────────────────────────────────

/**
 * 「每個 key 只放行一次」的閘門。去重收在出口：觸發來源（IntersectionObserver、
 * 捲動進度的 watch）天生會重複發火，收在這裡，來源端就不必各自維護旗子。
 */
export function createOnceGate() {
  const seen = new Set<string>();
  return (key: string) => {
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  };
}

const sectionViewGate = createOnceGate();

/**
 * 段落曝光：同一次載入內，同一個 term 只送一次。
 * 不必像 udn-75 在換頁時重置：本專題只有一頁，換語系是整頁重新載入。
 */
export function gaSectionViewOnce(term: string) {
  if (!import.meta.client) return;
  if (sectionViewGate(term)) sendGA('section_view', { term });
}

// ── 點擊事件 ────────────────────────────────────────────────────────────────

/**
 * 漢堡選單。term：
 *   章節 no_trapped | violation | manpower（錨點 id 去掉 -title，見 menuTerm）
 *   語系 lang_zh | lang_en
 */
export function gaClickMenu(term: string) {
  sendGA('click_menu', { term });
}

/** 章節錨點 id → click_menu 的 term：'no-trapped-title' → 'no_trapped' */
export function menuTerm(anchor: string) {
  return toTerm(anchor.replace(/-title$/, ''));
}

/**
 * 外連。area：
 *   button 按鈕（05 訂閱支持）
 *   inline 內文連結（02 鳴人堂專欄）
 *   source 資料來源（04 人力比較圖）
 */
export type GAButtonArea = 'button' | 'inline' | 'source';

export function gaClickButton(area: GAButtonArea, term: string) {
  sendGA('click_button', { area, term });
}

/**
 * 04 四縣市地圖。area：arrow 左右箭頭、side 點旁邊的地圖、town 點鄉鎮看人數；
 * term：切換後（town 則為目前）的縣市，見 toTerm。
 */
export type GAMapArea = 'arrow' | 'side' | 'town';

export function gaClickMap(area: GAMapArea, term: string) {
  sendGA('click_map', { area, term });
}

/** 程式裡的 id（camelCase／kebab-case）→ GA 的 term（snake_case）：'newTaipei' → 'new_taipei' */
export function toTerm(id: string) {
  return id
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/-/g, '_')
    .toLowerCase();
}
