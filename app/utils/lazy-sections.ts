// 下半部 section（03 violation、04 manpower、05 ending）延後 hydration（pages/index.vue 的 <LazyXxx :hydrate-on-visible>）。
// SSR／generate 的 HTML 一樣完整輸出，版面高度在 hydration 前就是最終的樣子（只差 mounted 才量的小調整，見下）；
// 延後的只有 JS：元件 chunk 的下載與執行、mounted 裡量尺寸、建 ScrollTrigger、綁捲動。開場主執行緒只剩 hero 與 02。
//
// - 提早量 LAZY_SECTION_MARGIN：section 離視窗還有幾個視窗高就開始 hydrate，捲到時 mounted 的量測、ScrollTrigger 都已就位，
//   不會看到「沒 hydrate 的原始 HTML」閃一下（例如圖表還是 SSR 的 pc 尺寸）。
// - mounted 才量的版面調整（圖表 pin 後的 tail、拼貼的 --gear-c…）會讓該 section 高度差幾十到兩百 px；
//   正常往下讀時它們在視窗下方發生，讀者看不到。
// - section 的 ScrollTrigger 在 hydrate 時才建，單獨建立的觸發點是「照當下捲動位置」量的：讀者已經在 section 裡面
//   （帶 hash、重新整理、程式跳過來）時，sticky 舞台、縮放中的拼貼會讓量到的位置偏掉（05 照片 PC 約 1000 px）；
//   hydrate 後的版面調整也不會回頭改已經建好的觸發點。所以 hydrate 完（pages/index.vue onHydrated）
//   排一次 ScrollTrigger.refresh(true)：整頁捲回頂端量、0.2 秒防抖合併、讀者正在捲動就等捲完。
// - 換語言還原進度、重新整理還原位置、帶 hash 進站（plugins/qa-scroll.client.ts）要照「最終版面」對位置：
//   換語言時一開始全部 hydrate（eagerSections()）；重新整理、hash 只提早到目標那一段（eagerSections(upTo)），
//   並等它們都 hydrate 完（whenSectionsHydrated）才捲，跟延後 hydration 之前的行為一樣。
// - 漢堡選單跳章節（ui/AppMenuAnchor.vue）：跳到 04 大標時，上方的 03 這時才 hydrate、高度會變（pad 上約 300 px）。
//   Chrome 的捲動錨定會自己補，Safari 不一定；所以跳完等目標上方的 section hydrate 完（lazySectionsBefore）再對一次。
//   目標 section 本身的調整都在大標下方，不影響落點。

/** 下半部延後 hydration 的 section（與 pages/index.vue 的順序一致） */
export const LAZY_SECTIONS = ['violation', 'manpower', 'ending'] as const;
export type LazySection = (typeof LAZY_SECTIONS)[number];

/** 離視窗還有 5 個視窗高就開始 hydrate（IntersectionObserver rootMargin，上下都算：往回捲也一樣）。
 *  手機快速滑動約每秒 5000～7000 px，5 個視窗高（mob 約 3300 px）在快滑時也還有半秒給 chunk 載入＋hydration */
export const LAZY_SECTION_MARGIN = '500% 0px';
/** 一開始就全部 hydrate：rootMargin 大到整頁都算在視窗內 */
export const EAGER_SECTION_MARGIN = '1000000px 0px';

/** LAZY_SECTIONS 的 index：這個（含）以前的 section 一開始就 hydrate；-1＝都延後 */
let eagerUntil = -1;
const hydrated = new Set<LazySection>();
let waiters: Array<() => boolean> = [];

/**
 * 要在 pages/index.vue setup 之前呼叫（plugin 階段）：upTo（含）以前的 section 這次載入不延後，一開始就 hydrate；
 * 不帶參數＝全部。只會往後延伸，不會縮回去。
 */
export function eagerSections(upTo: LazySection = LAZY_SECTIONS[LAZY_SECTIONS.length - 1]!) {
  eagerUntil = Math.max(eagerUntil, LAZY_SECTIONS.indexOf(upTo));
}

/**
 * root 指定成本頁的 document：不指定時 IntersectionObserver 以最外層視窗為準，頁面被嵌在 iframe 裡時
 * 會先被 iframe 的可視範圍裁掉，rootMargin 等於沒作用（要捲進畫面才 hydrate，eager 也失效）。
 * 舊瀏覽器不支援 Document 當 root（建構時丟錯）就不指定。
 */
function documentRoot(): Document | undefined {
  if (!import.meta.client) return undefined;
  try {
    new IntersectionObserver(() => {}, { root: document }).disconnect();
    return document;
  } catch {
    return undefined;
  }
}

/** 給 <LazyXxx :hydrate-on-visible> 的 IntersectionObserver 選項 */
export function sectionHydrateOptions(id: LazySection): IntersectionObserverInit {
  const eager = LAZY_SECTIONS.indexOf(id) <= eagerUntil;
  return { root: documentRoot(), rootMargin: eager ? EAGER_SECTION_MARGIN : LAZY_SECTION_MARGIN };
}

/** <LazyXxx @hydrated> */
export function markSectionHydrated(id: LazySection) {
  hydrated.add(id);
  waiters = waiters.filter((check) => !check());
}

/** 指定的 section（預設全部延後 hydration 的）都 hydrate 完 */
export function whenSectionsHydrated(ids: readonly LazySection[] = LAZY_SECTIONS): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      if (!ids.every((s) => hydrated.has(s))) return false;
      resolve();
      return true;
    };
    if (!check()) waiters.push(check);
  });
}

/** 排在 section id 之前、延後 hydration 的 section（id 不是 section 或在 03 之前＝空陣列） */
export function lazySectionsBefore(id: string | undefined): LazySection[] {
  const order: readonly string[] = ['hero', 'no-trapped', ...LAZY_SECTIONS];
  const i = id ? order.indexOf(id) : -1;
  return i < 0 ? [] : LAZY_SECTIONS.filter((s) => order.indexOf(s) < i);
}

/** lazySectionsBefore ＋ section 自己（自己是延後 hydration 的才算） */
export function lazySectionsThrough(id: string | undefined): LazySection[] {
  const before = lazySectionsBefore(id);
  return (LAZY_SECTIONS as readonly string[]).includes(id ?? '') ? [...before, id as LazySection] : before;
}
