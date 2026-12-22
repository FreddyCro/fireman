// 中英文切換後回到同一個位置（演算法見 utils/qa-scroll.ts），所有讀者預設啟用。
// 切換連結（ui/AppMenuLangs.vue）點下去時把錨點存進 sessionStorage，換頁後這裡讀出來捲回去；沒有錨點（一般進站）就什麼都不做。
// 開場 Loading（ui/AppLoading.vue）用 overflow: hidden 鎖捲動，不擋程式捲動：跳轉在遮罩底下完成，淡出後就在原位置。
// 等 hydration、字型、圖片都到位才捲：頁面沒有 ScrollTrigger pin（全是 CSS sticky、stable-vh），
// 這之後高度不會再變；保險起見 400ms 後再校正一次，使用者已經自己捲了就不動。
import { QA_STORAGE_KEY, domBox, resolveAnchor, type QaAnchor } from '~/utils/qa-scroll';

function readAnchor(): QaAnchor | null {
  const raw = sessionStorage.getItem(QA_STORAGE_KEY);
  sessionStorage.removeItem(QA_STORAGE_KEY);
  if (!raw) return null;
  try {
    const a = JSON.parse(raw) as QaAnchor;
    return Array.isArray(a.path) && typeof a.ratio === 'number' ? a : null;
  } catch {
    return null;
  }
}

const whenLoaded = () =>
  document.readyState === 'complete' ? Promise.resolve() : new Promise<void>((r) => addEventListener('load', () => r(), { once: true }));

export default defineNuxtPlugin(() => {
  const anchor = readAnchor();
  if (!anchor) return;
  // 瀏覽器自己的捲動還原（重新整理時）會跟這裡搶
  history.scrollRestoration = 'manual';

  let userScrolled = false;
  const markUser = () => (userScrolled = true);
  const events = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const;
  events.forEach((e) => addEventListener(e, markUser, { once: true, passive: true }));

  const jump = () => {
    if (userScrolled) return;
    // resolveAnchor 回傳視窗座標：錨點現在離視窗頂端多遠，就再往下捲多少
    scrollTo({ top: Math.round(window.scrollY + resolveAnchor(domBox(document.body), anchor)), behavior: 'instant' });
  };

  onNuxtReady(async () => {
    await Promise.all([whenLoaded(), document.fonts?.ready]);
    requestAnimationFrame(jump);
    setTimeout(() => {
      jump();
      events.forEach((e) => removeEventListener(e, markUser));
    }, 400);
  });
});
