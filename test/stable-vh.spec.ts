// SCSS function stable-vh()：跑道、間距用的固定高度單位（見 architecture/2026-12-09-inapp-webview-vh-design.md）
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import * as sass from 'sass';
import { describe, expect, it } from 'vitest';

const compile = (decl: string) =>
  sass.compileString(`@use 'mixins' as *;\n.x { ${decl} }`, {
    loadPaths: [resolve(__dirname, '../app/assets/styles')],
  }).css;

describe('stable-vh()', () => {
  it.each([
    ['height: stable-vh(var(--track));', 'calc(var(--track) * var(--stable-vh, 1vh))'],
    ['margin-top: stable-vh(-100);', 'calc(-100 * var(--stable-vh, 1vh))'],
    [
      'height: calc(stable-vh(100) + var(--steps) * stable-vh(80));',
      'calc(100 * var(--stable-vh, 1vh) + var(--steps) * 80 * var(--stable-vh, 1vh))',
    ],
    ['margin-bottom: max(0px, stable-vh(50) - var(--gear-below));', 'max(0px, 50 * var(--stable-vh, 1vh) - var(--gear-below))'],
  ])('%s → JS 執行前退回 1vh', (decl, expected) => {
    expect(compile(decl)).toContain(expected);
  });
});

// 原本寫 svh 的地方用 stable-svh（svh 基準），原本寫 vh 的用 stable-vh（lvh 基準）：
// Safari／Chrome 上 lvh 比 svh 多一條工具列高，換錯基準會讓段落接續重疊、小螢幕舞台內容超出。
describe('stable-svh()', () => {
  it('JS 執行前退回 1svh', () => {
    expect(compile('margin-top: stable-svh(-100);')).toContain('calc(-100 * var(--stable-svh, 1svh))');
  });
});

describe('原本是 svh 的地方用 stable-svh', () => {
  const root = resolve(__dirname, '..');
  const compileFile = (file: string) =>
    sass.compileString(`@use 'mixins' as *;\n${readFileSync(resolve(root, file), 'utf8')}`, {
      loadPaths: [resolve(root, 'app/assets/styles'), dirname(resolve(root, file))],
    }).css;
  const svh = (n: string) => `${n} * var(--stable-svh, 1svh)`;
  const vh = (n: string) => `${n} * var(--stable-vh, 1vh)`;

  it.each([
    ['app/components/02.no-trapped/NoTrapped.scss', [`margin-top: calc(${svh('-100')})`]],
    ['app/components/03.violation/Violation.scss', [`margin-top: calc(${svh('-100')})`]],
    [
      'app/components/05.ending/Ending.scss',
      [`max(0px, ${svh('50')} - var(--gear-below))`, `height: calc(${svh('var(--run)')})`],
    ],
    [
      'app/components/04.manpower/ManpowerChart.scss',
      [`calc(${svh('100')} + var(--steps) * ${vh('var(--step-vh)')})`, `min(560px, ${svh('90')})`, `min(720px, ${svh('92')})`],
    ],
    [
      'app/components/04.manpower/ManpowerIllustration.scss',
      [`calc(${svh('100')} + var(--steps) * ${vh('var(--step-vh)')})`, `calc(calc(${svh('100')}) - 240px)`],
    ],
    [
      'app/components/04.manpower/ManpowerPingtung.scss',
      [`calc(${svh('100')} + var(--steps) * ${vh('var(--step-vh)')})`, `(${svh('100')} - 300px) * 317 / 353`],
    ],
    ['app/components/04.manpower/Manpower.scss', [`min(550px, ${svh('75')})`, `min(645px, ${svh('80')})`]],
    ['app/components/ui/BlurTitle.scss', [`min(560px, ${svh('75')})`, `min(707px, ${svh('80')})`, `min(566px, ${svh('75')})`]],
  ])('%s', (file, expected) => {
    const css = compileFile(file);
    for (const s of expected) expect(css).toContain(s);
  });
});
