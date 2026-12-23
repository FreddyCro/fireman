import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  EAGER_SECTION_MARGIN,
  LAZY_SECTION_MARGIN,
  LAZY_SECTIONS,
  eagerSections,
  lazySectionsBefore,
  markSectionHydrated,
  sectionHydrateOptions,
  whenSectionsHydrated,
} from '../app/utils/lazy-sections';

const read = (path: string) => readFileSync(resolve(__dirname, '..', path), 'utf8');

describe('pages/index.vue 的延後 hydration', () => {
  const page = read('app/pages/index.vue');

  it('LAZY_SECTIONS 每一段都用 <LazyXxx :hydrate-on-visible> 並回報 hydrated', () => {
    const pascal = (id: string) => id.replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase());
    for (const id of LAZY_SECTIONS) {
      const tag = page.match(new RegExp(`<Lazy${pascal(id)}\\b[^>]*>`))?.[0] ?? '';
      expect(tag, id).toMatch(/:hydrate-on-visible=/);
      expect(tag, id).toMatch(new RegExp(`@hydrated="markSectionHydrated\\('${id}'\\)"`));
    }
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

  it('sectionHydrateOptions：平常提早 LAZY_SECTION_MARGIN，eagerSections() 之後整頁都算可見', () => {
    expect(sectionHydrateOptions().rootMargin).toBe(LAZY_SECTION_MARGIN);
    eagerSections();
    expect(sectionHydrateOptions().rootMargin).toBe(EAGER_SECTION_MARGIN);
  });
});
