// SCSS function stable-vh()：跑道、間距用的固定高度單位（見 architecture/2026-12-09-inapp-webview-vh-design.md）
import { resolve } from 'node:path';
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
