// section_view 的觸發來源之一：`v-ga-view="term"` 指令，元素進入視窗就回報一次。
// 作法比照 udn-75 的 plugins/ga-section-view.ts。
//
// ⚠️ 本檔**不能**是 .client.ts：本專案 ssr: true，Vue 的 SSR renderer 遇到模板上的自訂指令
//    會去查它的 getSSRProps，指令只在 client 註冊的話伺端查到 undefined，整頁 500。
//    故指令雙端註冊，IntersectionObserver 只在 mounted（本來就只在 client 跑）才建立。
//
// 判定：threshold 0 ＋ 底部 -25% rootMargin —— 元素要進到視窗下緣往上 25% 那條線才算看到。
// 不用 threshold 比例：很多段落（pin 的跑道、拼貼）比視窗高，可見比例永遠到不了。
//
// 去重收在 gaSectionViewOnce（utils/tracking-event.ts），這裡持續觀測、不 unobserve。
//
// 被 pin 的 canvas 舞台（hero、逃生、火災圖表）不走這支：它們「被看到」的時機在捲動進度上，
// 改用 composables/useGaViewAt.ts。
import type { Directive } from 'vue';
import { gaSectionViewOnce } from '~/utils/tracking-event';

const ATTR = 'data-ga-view';

declare module 'vue' {
  interface GlobalDirectives {
    vGaView: Directive<HTMLElement, string | undefined>;
  }
}

export default defineNuxtPlugin((nuxtApp) => {
  let observer: IntersectionObserver | null = null;

  // 惰性建立，只會從 mounted 進來，必然在 client
  const getObserver = () =>
    (observer ??= new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) gaSectionViewOnce((entry.target as HTMLElement).getAttribute(ATTR) ?? '');
        }
      },
      { threshold: 0, rootMargin: '0px 0px -25% 0px' },
    ));

  nuxtApp.vueApp.directive<HTMLElement, string | undefined>('gaView', {
    // SSR 只輸出屬性（也方便在 devtools 看出哪個元素掛了哪個 term）
    getSSRProps: (binding) => (binding.value ? { [ATTR]: binding.value } : {}),

    mounted(el, binding) {
      if (!binding.value) return;
      el.setAttribute(ATTR, binding.value);
      getObserver().observe(el);
    },

    unmounted(el) {
      observer?.unobserve(el);
    },
  });
});
