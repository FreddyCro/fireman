import { existsSync, readFileSync } from 'node:fs';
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

describe('素材欄寬度（CaseStory.scss）', () => {
  const scss = readFileSync(resolve(__dirname, '../app/components/ui/CaseStory.scss'), 'utf8');
  // .case-story 根規則裡某個 rwd-min 區塊的內容（括號配對取出）
  const rootBlock = (bp: string) => {
    const root = scss.indexOf('.case-story {');
    const start = scss.indexOf(`@include rwd-min('${bp}') {`, root);
    let depth = 0;
    for (let i = scss.indexOf('{', start); i < scss.length; i++) {
      if (scss[i] === '{') depth++;
      else if (scss[i] === '}' && --depth === 0) return scss.slice(start, i + 1);
    }
    return '';
  };

  it('#138 pad：放大後（active＝素材欄滿寬）600，平常 400', () => {
    const pad = rootBlock('tablet');
    expect(pad).toMatch(/--list-w:\s*600px/);
    expect(pad).toMatch(/--w-idle:\s*400px/);
  });

  it('pc 維持 500 欄（放大後 500）', () => {
    expect(rootBlock('pc')).toMatch(/--list-w:\s*500px/);
  });

  // 設計師回饋（FEEDBACK_1222 第 16、43、45 列）「案件區尾端底部沒有完全對齊」：收尾時左欄底＝list 底，
  // 最後一張 active 的 margin-bottom 20 讓左欄比右欄低 20；pc 去掉，區塊下方 80 → 100 補回原本距離
  it('pc 收尾齊底：最後一張 active 不留下邊距，案件區下方 100', () => {
    const pc = rootBlock('pc');
    expect(pc).toMatch(/margin-bottom:\s*100px/);
    expect(scss).toMatch(
      /&__item--active:last-child\s*\{\s*@include rwd-min\('pc'\)\s*\{\s*margin-bottom:\s*0;?\s*\}\s*\}/,
    );
  });

  // 使用者決定（1222）：情境圖（屏東溫度計、桃園延燒路徑）pad 放大後也 600；pc 維持 400
  it('#138 情境圖：pad 放大後 600、pc 400，steps 用這個變數', () => {
    expect(rootBlock('tablet')).toMatch(/--w-steps-active:\s*600px/);
    expect(rootBlock('pc')).toMatch(/--w-steps-active:\s*400px/);
    expect(scss).toMatch(/--w-active:\s*var\(--w-steps-active\)/);
  });
});
