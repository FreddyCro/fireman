// webp ＋ fallback 成對（設計見 architecture/2026-12-08-image-optimization-design.md）。
// 程式寫 fallback 檔名（jpg / png），webp 路徑由 webpOf() 推；兩邊缺一個，對應的瀏覽器就會破圖。
import { existsSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { webpOf } from '../app/utils/webp';

const ROOT = resolve(__dirname, '../public');
const walk = (dir: string, out: string[] = []): string[] => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else out.push(`/${relative(ROOT, full).split('\\').join('/')}`);
  }
  return out;
};
const files = walk(join(ROOT, 'img'));
const has = (p: string) => existsSync(join(ROOT, p));

describe('public/img 的 webp 與 fallback', () => {
  it.each(files.filter((f) => /\.(jpe?g|png)$/i.test(f)))('%s 有對應的 webp', (f) => {
    expect(has(webpOf(f))).toBe(true);
  });

  it.each(files.filter((f) => f.endsWith('.webp')))('%s 有對應的 jpg 或 png', (f) => {
    const stem = f.replace(/\.webp$/, '');
    expect(has(`${stem}.jpg`) || has(`${stem}.png`)).toBe(true);
  });
});

describe('webpOf', () => {
  it('jpg / png 換成 webp', () => {
    expect(webpOf('/img/hero/1-1.jpg')).toBe('/img/hero/1-1.webp');
    expect(webpOf('/img/no-trapped/escape/story3-1_foot_pc.png')).toBe('/img/no-trapped/escape/story3-1_foot_pc.webp');
  });

  it('svg、影片、外部網址、/img 以外的路徑不動', () => {
    for (const p of ['/img/violation/title0101_pc.svg', '/img/hero/3-6.mp4', 'https://x.com/a.jpg', 'meta.jpg'])
      expect(webpOf(p)).toBe(p);
  });
});
