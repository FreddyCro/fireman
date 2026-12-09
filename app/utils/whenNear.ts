/**
 * 元素進入畫面（含 rootMargin，預設前後 1.5 個視窗高）時 resolve。
 * 給「接近了才載」的素材與圖資用（paper-scroll 的 lazy 場景、04 的鄉鎮圖資）。
 */
export function whenNear(el: Element, rootMargin = '150% 0px'): Promise<void> {
  return new Promise((resolve) => {
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        resolve();
      },
      { rootMargin },
    );
    io.observe(el);
  });
}
