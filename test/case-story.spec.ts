import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CASES as NO_TRAPPED } from '../app/utils/02.no-trapped/cases';
import { CASES as VIOLATION } from '../app/utils/03.violation/cases';
import { isMedia, stepAt } from '../app/utils/case-story';
import zhNoTrapped from '../app/locales/zh/section-no-trapped.json';
import zhViolation from '../app/locales/zh/section-violation.json';

const PUBLIC = resolve(__dirname, '../public');

describe('stepAt', () => {
  it('中線還沒到圖上緣（負進度）停在第一張', () => {
    expect(stepAt(-0.5, 3)).toBe(0);
  });

  it('依進度平均切成幾段', () => {
    expect(stepAt(0, 3)).toBe(0);
    expect(stepAt(0.34, 3)).toBe(1);
    expect(stepAt(0.67, 3)).toBe(2);
  });

  it('走過圖下緣停在最後一張', () => {
    expect(stepAt(1, 3)).toBe(2);
    expect(stepAt(2, 2)).toBe(1);
  });
});

describe('案例版面與文案對應', () => {
  const sections = [
    { name: 'no-trapped', cases: NO_TRAPPED, copy: zhNoTrapped.cases as Record<string, { items: Record<string, unknown> }> },
    { name: 'violation', cases: VIOLATION, copy: zhViolation.cases as Record<string, { items: Record<string, unknown> }> },
  ];

  for (const { name, cases, copy } of sections) {
    for (const c of cases) {
      it(`${name}/${c.id}：每個 item 在中文文案都有對應`, () => {
        const items = copy[c.id]?.items ?? {};
        expect(Object.keys(items).sort()).toEqual(c.items.map((it) => it.id).sort());
      });

      it(`${name}/${c.id}：至少一個會 active 的素材`, () => {
        expect(c.items.some(isMedia)).toBe(true);
      });

      it(`${name}/${c.id}：引用的圖（含英文版 en.src）都在 public/`, () => {
        const paths = c.items.flatMap((it) => {
          if (it.kind === 'doc') return [it.src, it.focus];
          if (it.kind === 'steps') return it.srcs;
          if (it.kind === 'photo') return [it.src, ...(it.en ? [it.en.src] : []), ...(it.arrows ?? []).map((a) => a.src)];
          return [];
        });
        // focusPcPadOnly 的焦點圖檔名本身就帶 _pcpad，路徑照寫，不用另外補後綴
        expect(paths.filter((p) => !existsSync(resolve(PUBLIC, `.${p}`)))).toEqual([]);
      });
    }
  }
});
