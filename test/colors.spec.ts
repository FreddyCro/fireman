import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ORANGE } from '../app/utils/constants';

// 全站橘色同時存在 SCSS、JS、SVG 素材三處，改一邊忘了另一邊不會有任何錯誤訊號。
const scss = readFileSync(resolve(__dirname, '../app/assets/styles/colors.scss'), 'utf8');

function svgFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = join(dir, d.name);
    if (d.isDirectory()) return svgFiles(p);
    return d.name.endsWith('.svg') ? [p] : [];
  });
}

describe('colors', () => {
  it('colors.scss 的 $orange 與 constants.ts 的 ORANGE 一致', () => {
    const match = scss.match(/^\$orange:\s*(#[0-9a-f]{6});/im);
    expect(match?.[1]?.toLowerCase()).toBe(ORANGE.toLowerCase());
  });

  it('SVG 素材沒有殘留舊橘 #ED7223', () => {
    const stale = svgFiles(resolve(__dirname, '../public/img')).filter((f) =>
      /#ed7223/i.test(readFileSync(f, 'utf8')),
    );
    expect(stale).toEqual([]);
  });
});
