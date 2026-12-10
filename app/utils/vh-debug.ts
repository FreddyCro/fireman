// ?vhdebug：右上角即時顯示各種視窗高度，真機上確認 App 內建瀏覽器（LINE 等 WebView）
// 收合工具列時 vh 有沒有變、頁面總高有沒有跟著變。見 architecture/2026-12-09-inapp-webview-vh-design.md
import { STABLE_SVH_VAR, STABLE_VH_VAR, measureLvh } from './paper-scroll/viewport';

export function isVhDebug(search: string): boolean {
  return new URLSearchParams(search).has('vhdebug');
}

export function mountVhDebug(): void {
  const html = document.documentElement;
  const panel = document.createElement('pre');
  panel.style.cssText =
    'position:fixed;top:4px;right:4px;z-index:2147483647;margin:0;padding:6px 8px;pointer-events:none;' +
    'background:rgba(0,0,0,.75);color:#0f0;font:11px/1.4 ui-monospace,Menlo,monospace;white-space:pre;';
  const svhProbe = document.createElement('div');
  svhProbe.style.cssText = 'position:fixed;top:0;left:0;width:0;visibility:hidden;pointer-events:none;height:100svh';
  html.append(panel, svhProbe);

  let lastScrollH = html.scrollHeight;
  let change = '—';
  let raf = 0;
  const render = () => {
    raf = 0;
    const scrollH = html.scrollHeight;
    if (scrollH !== lastScrollH) {
      const d = scrollH - lastScrollH;
      change = `${d > 0 ? '+' : ''}${d}px @ ${new Date().toLocaleTimeString()}`;
      lastScrollH = scrollH;
    }
    panel.textContent = [
      `innerHeight   ${innerHeight}`,
      `clientHeight  ${html.clientHeight}`,
      `visualVP      ${window.visualViewport ? Math.round(window.visualViewport.height) : '—'}`,
      `lvh           ${measureLvh()}`,
      `svh           ${svhProbe.offsetHeight}`,
      `stable-vh     ${getComputedStyle(html).getPropertyValue(STABLE_VH_VAR) || '—'}`,
      `stable-svh    ${getComputedStyle(html).getPropertyValue(STABLE_SVH_VAR) || '—'}`,
      `scrollHeight  ${scrollH}`,
      `scrollY       ${Math.round(scrollY)}`,
      `總高上次變化  ${change}`,
    ].join('\n');
  };
  const schedule = () => {
    if (!raf) raf = requestAnimationFrame(render);
  };
  addEventListener('resize', schedule);
  addEventListener('scroll', schedule, { passive: true });
  window.visualViewport?.addEventListener('resize', schedule);
  render();
}
