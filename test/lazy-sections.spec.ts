import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  EAGER_SECTION_MARGIN,
  LAZY_SECTION_MARGIN,
  LAZY_SECTIONS,
  eagerSections,
  lazySectionsBefore,
  lazySectionsThrough,
  markSectionHydrated,
  sectionHydrateOptions,
  whenSectionsHydrated,
} from '../app/utils/lazy-sections';

const read = (path: string) => readFileSync(resolve(__dirname, '..', path), 'utf8');

describe('pages/index.vue 的延後 hydration', () => {
  const page = read('app/pages/index.vue');

  it('LAZY_SECTIONS 每一段都用 <LazyXxx :hydrate-on-visible>（各自的選項）並回報 hydrated', () => {
    const pascal = (id: string) => id.replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase());
    for (const id of LAZY_SECTIONS) {
      const tag = page.match(new RegExp(`<Lazy${pascal(id)}\\b[^>]*>`))?.[0] ?? '';
      expect(tag, id).toMatch(new RegExp(`:hydrate-on-visible="lazy\\.${id}"`));
      expect(tag, id).toMatch(new RegExp(`@hydrated="onHydrated\\('${id}'\\)"`));
    }
  });

  it('選項在 setup 依 section 各算一次（plugin 的 eagerSections(upTo) 已經先跑）', () => {
    expect(page).toMatch(/LAZY_SECTIONS\.map\(\(id\) => \[id, sectionHydrateOptions\(id\)\]\)/);
  });

  it('hydrate 完：記下已 hydrate，並排一次（防抖、捲動停了才跑的）ScrollTrigger.refresh', () => {
    const handler = page.match(/function onHydrated[\s\S]*?\n\}/)?.[0] ?? '';
    expect(handler).toMatch(/markSectionHydrated\(id\)/);
    // refresh(true)＝ScrollTrigger 的 safe 版：0.2 秒防抖合併、讀者正在捲動就等 scrollEnd
    expect(handler).toMatch(/ScrollTrigger\.refresh\(true\)/);
  });

  it('首屏的 hero、02 不延後（開場就要動）', () => {
    expect(page).toMatch(/<Hero\s*\/>/);
    expect(page).toMatch(/<NoTrapped\s*\/>/);
  });
});

describe('lazy-sections', () => {
  it('lazySectionsBefore：只列排在前面、延後 hydration 的 section', () => {
    expect(lazySectionsBefore('no-trapped')).toEqual([]);
    expect(lazySectionsBefore('violation')).toEqual([]);
    expect(lazySectionsBefore('manpower')).toEqual(['violation']);
    expect(lazySectionsBefore('ending')).toEqual(['violation', 'manpower']);
    expect(lazySectionsBefore(undefined)).toEqual([]);
    expect(lazySectionsBefore('unknown')).toEqual([]);
  });

  it('whenSectionsHydrated：指定的 section 都回報後才 resolve，預設等全部', async () => {
    const done: string[] = [];
    void whenSectionsHydrated(['violation']).then(() => done.push('violation'));
    void whenSectionsHydrated().then(() => done.push('all'));
    await Promise.resolve();
    expect(done).toEqual([]);

    markSectionHydrated('violation');
    await Promise.resolve();
    expect(done).toEqual(['violation']);

    markSectionHydrated('manpower');
    markSectionHydrated('ending');
    await Promise.resolve();
    expect(done).toEqual(['violation', 'all']);

    // 已經都好了：立刻 resolve
    await expect(whenSectionsHydrated()).resolves.toBeUndefined();
  });

  it('lazySectionsThrough：排在前面的＋自己（自己不是延後的就只有前面的）', () => {
    expect(lazySectionsThrough('hero')).toEqual([]);
    expect(lazySectionsThrough('no-trapped')).toEqual([]);
    expect(lazySectionsThrough('violation')).toEqual(['violation']);
    expect(lazySectionsThrough('manpower')).toEqual(['violation', 'manpower']);
    expect(lazySectionsThrough('ending')).toEqual(['violation', 'manpower', 'ending']);
    expect(lazySectionsThrough(undefined)).toEqual([]);
  });

  // 這兩個測試共用模組狀態：先只提早到 04，再全部提早
  it('eagerSections(upTo)：只有 upTo 和它前面的 section 一開始就 hydrate，後面的照常延後', () => {
    for (const id of LAZY_SECTIONS) expect(sectionHydrateOptions(id).rootMargin, id).toBe(LAZY_SECTION_MARGIN);
    eagerSections('manpower');
    expect(sectionHydrateOptions('violation').rootMargin).toBe(EAGER_SECTION_MARGIN);
    expect(sectionHydrateOptions('manpower').rootMargin).toBe(EAGER_SECTION_MARGIN);
    expect(sectionHydrateOptions('ending').rootMargin).toBe(LAZY_SECTION_MARGIN);
    // 已經提早的不會被縮回去
    eagerSections('violation');
    expect(sectionHydrateOptions('manpower').rootMargin).toBe(EAGER_SECTION_MARGIN);
  });

  it('sectionHydrateOptions：eagerSections() 不帶參數＝全部提早', () => {
    expect(sectionHydrateOptions('ending').rootMargin).toBe(LAZY_SECTION_MARGIN);
    eagerSections();
    for (const id of LAZY_SECTIONS) expect(sectionHydrateOptions(id).rootMargin, id).toBe(EAGER_SECTION_MARGIN);
  });
});
