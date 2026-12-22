// #122 錨點：讀者在某章中間時，點選單裡「目前章節」也要能回到該章開頭。
// common-components 的 .nmd-menu__link--isCurrent 寫死 pointer-events: none（原本給「目前頁面」的外站連結用），
// 紅箭頭那一項因此點不到、選單也關不掉。AppMenuAnchor 要把它打開，箭頭與灰字樣式照舊。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(resolve(__dirname, '..', path), 'utf8');

/** .vue 的 <style> 內容 */
const styleOf = (vue: string) => [...vue.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');

describe('AppMenuAnchor 目前章節可點', () => {
  it('前提：common-components 把目前項目設成 pointer-events: none', () => {
    const lib = read('node_modules/@udn-digital-center/common-components/src/components/NmdMenu/index.scss');
    expect(lib).toMatch(/&--isCurrent\s*\{[^}]*pointer-events:\s*none/);
  });

  it('AppMenuAnchor 的樣式把目前項目的 pointer-events 打開、游標改回手指', () => {
    const style = styleOf(read('app/components/ui/AppMenuAnchor.vue'));
    const rule = style.match(/--isCurrent[^{]*\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toMatch(/pointer-events:\s*auto/);
    expect(rule).toMatch(/cursor:\s*pointer/);
  });
});
