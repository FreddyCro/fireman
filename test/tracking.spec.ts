import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { TRACKING_IDLE_TIMEOUT_MS, useTracking } from '../app/utils/tracking';

// 在假的 window／document 上跑 useTracking() 產生的 inline script：
// 外部腳本要等 window.load ＋閒置才插入，佇列（dataLayer 等）要立刻建立、延後期間推的事件不能丟。
function fakeBrowser(readyState: 'loading' | 'complete' = 'loading') {
  const inserted: string[] = [];
  const loadListeners: Array<() => void> = [];
  const idle: Array<{ cb: () => void; timeout?: number }> = [];
  const scriptEl = { parentNode: { insertBefore: (el: { src: string }) => inserted.push(el.src) } };
  const document = {
    readyState,
    referrer: '',
    location: { protocol: 'https:', href: 'https://example.test/a/b/c/' },
    createElement: () => ({ src: '' }),
    getElementsByTagName: () => [scriptEl],
    getElementById: () => scriptEl,
    querySelector: () => ({ innerHTML: 'title' }),
  };
  const window: Record<string, unknown> = {
    addEventListener: (type: string, fn: () => void) => {
      if (type === 'load') loadListeners.push(fn);
    },
    requestIdleCallback: (cb: () => void, opts?: { timeout?: number }) => idle.push({ cb, timeout: opts?.timeout }),
    location: document.location,
  };
  window.window = window;
  window.document = document;
  window.setTimeout = setTimeout;
  const ctx = vm.createContext(window);

  const run = () => {
    for (const s of useTracking().script) {
      // inline script 在瀏覽器是全域執行：var、function 宣告掛在 window 上
      vm.runInContext(s.innerHTML, ctx);
    }
  };
  const fireLoad = () => loadListeners.splice(0).forEach((fn) => fn());
  const fireIdle = () => idle.splice(0).forEach(({ cb }) => cb());
  return { window, inserted, idle, run, fireLoad, fireIdle };
}

describe('追蹤碼延後載入', () => {
  it('window.load 之前不插入任何外部腳本，但 dataLayer 已建立並推入 gtm.start、config', () => {
    const b = fakeBrowser();
    b.run();
    expect(b.inserted).toEqual([]);
    const dl = b.window.dataLayer as unknown[];
    expect(dl.some((e) => typeof e === 'object' && e !== null && 'gtm.start' in e)).toBe(true);
    expect(dl.some((e) => Array.from(e as ArrayLike<unknown>)[0] === 'config')).toBe(true);
    expect(typeof b.window.gtag).toBe('function');
  });

  it('load 之後等閒置（有 timeout 上限）才插入 gtm、comScore、Alexa、etu', () => {
    const b = fakeBrowser();
    b.run();
    b.fireLoad();
    expect(b.inserted).toEqual([]);
    expect(b.idle.every((i) => i.timeout === TRACKING_IDLE_TIMEOUT_MS)).toBe(true);
    b.fireIdle();
    expect(b.inserted).toHaveLength(4);
    expect(b.inserted.some((s) => s.includes('googletagmanager.com/gtm.js?id='))).toBe(true);
    expect(b.inserted.some((s) => s.includes('scorecardresearch.com/beacon.js'))).toBe(true);
    expect(b.inserted.some((s) => s.includes('atrk.js'))).toBe(true);
    expect(b.inserted.some((s) => s.includes('rec.udn.com/er.js'))).toBe(true);
  });

  it('延後期間送的事件留在 dataLayer，排在 config 之後，等 gtm.js 載入後依序送出', () => {
    const b = fakeBrowser();
    b.run();
    (b.window.gtag as (...a: unknown[]) => void)('event', 'click_menu', { term: 'violation' });
    const dl = (b.window.dataLayer as ArrayLike<unknown>[]).map((e) => Array.from(e as ArrayLike<unknown>)[0] ?? e);
    expect(dl.indexOf('event')).toBeGreaterThan(dl.indexOf('config'));
  });

  it('script 執行時頁面已經 load 完（readyState complete）就直接等閒置', () => {
    const b = fakeBrowser('complete');
    b.run();
    expect(b.inserted).toEqual([]);
    b.fireIdle();
    expect(b.inserted).toHaveLength(4);
  });
});
