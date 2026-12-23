// 延後 hydrate 的段落載入後 ScrollTrigger 位置偏移、帶 hash／重新整理落點被推（1223 複測、1224 量測）。
// 原因與做法見 architecture/startup-performance.md「ScrollTrigger 重算與落點」。這裡鎖住接線，演算法在 qa-scroll.spec、lazy-sections.spec。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(resolve(__dirname, '..', path), 'utf8');

describe('案例區高度一變就重算後面的觸發點', () => {
  const vue = read('app/components/ui/CaseStory.vue');

  it('ResizeObserver 也看根元素，高度和上次不同（不含第一次回報）才排 ScrollTrigger.refresh(true)', () => {
    expect(vue).toMatch(/resizeObs\.observe\(root\.value\)/);
    const handler = vue.match(/function onRootResize[\s\S]*?\n\}/)?.[0] ?? '';
    expect(handler).toMatch(/rootH !== null && h !== rootH/);
    // safe 版：防抖、捲動中等捲完；不用強制版 refresh()（捲動當下重算）
    expect(handler).toMatch(/ScrollTrigger\.refresh\(true\)/);
  });
});

describe('載入後對位（plugins/qa-scroll.client.ts）', () => {
  const plugin = read('app/plugins/qa-scroll.client.ts');

  it('離開時（pagehide）記下錨點，重新整理／上一頁回來照錨點對回去', () => {
    expect(plugin).toMatch(/addEventListener\('pagehide', saveOnLeave\)/);
    expect(plugin).toMatch(/RELOAD_STORAGE_KEY/);
    expect(plugin).toMatch(/reloadAnchor\(take\(RELOAD_STORAGE_KEY\), location\.pathname, navigationType\(\)\)/);
  });

  it('帶 hash：位置和漢堡選單同一支（anchorScrollTop）', () => {
    expect(plugin).toMatch(/anchorScrollTop\(el\)/);
    expect(read('app/components/ui/AppMenuAnchor.vue')).toMatch(/anchorScrollTop\(el\)/);
  });

  it('重新整理、hash 只提早 hydrate 到目標那一段；換語言維持全部', () => {
    expect(plugin).toMatch(/lazySectionsThrough\(sectionOfAnchor\(reload\)\)/);
    expect(plugin).toMatch(/lazySectionsThrough\(el\.closest\('section'\)\?\.id\)/);
    expect(plugin).toMatch(/if \(lang\) return \{ sections: 'all'/);
  });

  it('等待期間版面一變就在 paint 前對回去，對完拆掉', () => {
    expect(plugin).toMatch(/new ResizeObserver\(jump\)/);
    expect(plugin).toMatch(/keep\.disconnect\(\)/);
  });
});
