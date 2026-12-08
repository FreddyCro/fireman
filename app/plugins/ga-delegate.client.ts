// 通用事件的觸發：在 document 上掛一次 click 委派，抓 common-components 產生的連結
// （NmdHeader 的 logo／訂閱鈕、NmdHeaderShare、NmdShare，以及照 NmdFooter markup
// 自製的 AppFooterBar）。這些元件在 node_modules 裡、掛不了 @click，但會輸出 data-ga。
// 連結 → 事件的對照在 utils/tracking-event.ts 的 resolveLinkEvent。
//
// 作法比照 udn-75 的 plugins/ga-delegate.client.ts。
//
// 為什麼是 capture 階段：這些都是 target="_blank" 外連，capture 由上往下、
// 在任何元件 handler 之前執行，最不會在導航開始後才跑到。
// 為什麼不用 pointerdown：那會把「按下但拖走／取消」也算成一次點擊。
import { resolveLinkEvent, sendGA } from '~/utils/tracking-event';

export default defineNuxtPlugin(() => {
  document.addEventListener(
    'click',
    (e) => {
      const link = (e.target as Element | null)?.closest?.('a');
      if (!link) return;

      const hit = resolveLinkEvent({
        ga: link.getAttribute('data-ga'),
        href: link.getAttribute('href'),
        inFooterNav: !!link.closest('.nmd-footer__nav'),
      });
      if (hit) sendGA(hit.action, hit.params);
    },
    { capture: true },
  );
});
