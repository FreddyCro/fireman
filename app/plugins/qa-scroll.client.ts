// 載入後對回「該在的位置」，三種入口共用同一套流程（演算法見 utils/qa-scroll.ts）：
// 1. 中英文切換（整頁換頁）後回到同一個位置，不跳回頁首。所有讀者預設啟用（原本只在 ?qa 設計師檢查模式，1222 改成預設）；
//    切換連結（ui/AppMenuLangs.vue）點下去時把錨點存進 sessionStorage，換頁後這裡讀出來捲回去。檔名與 Qa 前綴是當時留下的名字。
// 2. 重新整理、上一頁／下一頁回到本頁：離開時（pagehide）記下錨點，回來照錨點對回去，不用瀏覽器的像素還原
//    （上方延後 hydrate 的段落、案例區 active 放大都會讓版面和離開時不同，像素還原實測偏 58～550 px）。
// 3. 帶 hash 進站（/#manpower、/en#manpower-title）：瀏覽器先照 SSR 版面捲過去，上方段落 hydrate 後高度會變，
//    Chrome 有捲動錨定不一定補得到（1280 寬偏 81 px）、Safari 沒有（偏 234～261 px）；等好了再對一次，位置同漢堡選單（anchorScrollTop）。
// 都沒有（一般進站）就什麼都不做。
//
// 開場 Loading（ui/AppLoading.vue）用 overflow: hidden 鎖捲動，不擋程式捲動：跳轉在遮罩底下完成，淡出後就在原位置。
// 等 hydration、字型、圖片都到位才捲：頁面沒有 ScrollTrigger pin（全是 CSS sticky、stable-vh），
// 這之後高度不會再變；保險起見 400ms 後再校正一次，使用者已經自己捲了就不動。
// 下半部 section 平常延後 hydration（utils/lazy-sections.ts），它們 mounted 才量的版面調整會讓高度差一點：
// 換語言時改成一開始全部 hydrate；重新整理、hash 只提早到目標那一段（後面的照常延後，不影響落點），等它們都 hydrate 完才捲。
import { eagerSections, lazySectionsThrough, whenSectionsHydrated, type LazySection } from '~/utils/lazy-sections';
import {
  QA_STORAGE_KEY,
  RELOAD_STORAGE_KEY,
  anchorScrollTop,
  captureAnchor,
  domBox,
  parseAnchor,
  reloadAnchor,
  resolveAnchor,
  sectionOfAnchor,
  type SavedScroll,
} from '~/utils/qa-scroll';

function take(key: string): string | null {
  try {
    const raw = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    return raw;
  } catch {
    // sessionStorage 不能用（隱私模式等）
    return null;
  }
}

const navigationType = () => (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;

/** 離開時記下錨點（視窗座標、參考線是視窗頂端；選單打開鎖住捲動時也準） */
function saveOnLeave() {
  try {
    const saved: SavedScroll = { path: location.pathname, anchor: captureAnchor(domBox(document.body), 0) };
    sessionStorage.setItem(RELOAD_STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // 不能存就照瀏覽器自己的還原
  }
}

/** hash 指到的元素（解析不了、找不到就算了） */
function hashTarget(): HTMLElement | null {
  if (location.hash.length < 2) return null;
  try {
    return document.getElementById(decodeURIComponent(location.hash.slice(1)));
  } catch {
    return null;
  }
}

/** 要等哪幾段 hydrate、怎麼算目標位置（回傳捲動位置） */
interface Target {
  sections: readonly LazySection[] | 'all';
  top: () => number;
}

function pickTarget(): Target | null {
  // resolveAnchor 回傳視窗座標：錨點現在離視窗頂端多遠，就再往下捲多少
  const anchorTop = (a: NonNullable<ReturnType<typeof parseAnchor>>) => () =>
    window.scrollY + resolveAnchor(domBox(document.body), a);

  // 兩個 key 都要讀掉，避免留到下一次
  const lang = parseAnchor(take(QA_STORAGE_KEY));
  const reload = reloadAnchor(take(RELOAD_STORAGE_KEY), location.pathname, navigationType());
  if (lang) return { sections: 'all', top: anchorTop(lang) };
  if (reload) return { sections: lazySectionsThrough(sectionOfAnchor(reload)), top: anchorTop(reload) };
  const el = hashTarget();
  if (el) return { sections: lazySectionsThrough(el.closest('section')?.id), top: () => anchorScrollTop(el) };
  return null;
}

const whenLoaded = () =>
  document.readyState === 'complete' ? Promise.resolve() : new Promise<void>((r) => addEventListener('load', () => r(), { once: true }));

export default defineNuxtPlugin(() => {
  addEventListener('pagehide', saveOnLeave);

  const target = pickTarget();
  if (!target) return;
  const { sections } = target;
  if (sections === 'all') eagerSections();
  else if (sections.length) eagerSections(sections[sections.length - 1]);
  // 瀏覽器自己的捲動還原（重新整理時）會跟這裡搶
  history.scrollRestoration = 'manual';

  let userScrolled = false;
  const markUser = () => (userScrolled = true);
  const events = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const;
  events.forEach((e) => addEventListener(e, markUser, { once: true, passive: true }));

  const jump = () => {
    if (userScrolled) return;
    scrollTo({ top: Math.round(target.top()), behavior: 'instant' });
  };

  // 等待期間版面一變（hydrate、tail、案例區量測、字型…）就立刻對回去：ResizeObserver 在 layout 之後、paint 之前回呼，
  // 讀者看不到中間被推開的那一格（Loading 遮罩有時比 hydrate 早淡出，只靠最後一次對位會閃一下）
  const keep = new ResizeObserver(jump);
  keep.observe(document.body);

  onNuxtReady(async () => {
    // section 的 chunk 載入失敗時 hydrated 不會來：最多等 5 秒，照當下版面捲
    const hydrated = sections === 'all' ? whenSectionsHydrated() : whenSectionsHydrated(sections);
    const settled = Promise.race([hydrated, new Promise((r) => setTimeout(r, 5000))]);
    await Promise.all([whenLoaded(), document.fonts?.ready, settled]);
    requestAnimationFrame(jump);
    setTimeout(() => {
      jump();
      keep.disconnect();
      events.forEach((e) => removeEventListener(e, markUser));
    }, 400);
  });
});
