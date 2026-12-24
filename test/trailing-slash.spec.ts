// 中英文網址最後都要有 /：vip.udn.com 收到沒有 / 的網址會 301 轉到內部網域（gcnm.udn.com.tw）
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import en from '../app/locales/en/meta.json';
import zh from '../app/locales/zh/meta.json';
import { buildShareUrls } from '../app/utils/share';
import { withTrailingSlash } from '../app/utils/trailing-slash';

const read = (p: string) => readFileSync(resolve(__dirname, '..', p), 'utf8');
const SITE = 'https://vip.udn.com/newmedia/2026/firefighter_the_cost_of_duty';

describe('網址結尾的 /', () => {
  it.each([
    [SITE, `${SITE}/`],
    [`${SITE}/`, `${SITE}/`],
    [`${SITE}/en`, `${SITE}/en/`],
    [`${SITE}/en?a=1#b`, `${SITE}/en/?a=1#b`],
    [`${SITE}/en/?a=1/2`, `${SITE}/en/?a=1/2`],
    ['/', '/'],
  ])('%s → %s', (url, out) => {
    expect(withTrailingSlash(url)).toBe(out);
  });

  it('語言切換的路由帶 /（i18n trailingSlash）', () => {
    expect(read('nuxt.config.ts')).toMatch(/^\s*trailingSlash: true,$/m);
  });

  it('canonical、hreflang、og:url 補 /', () => {
    const app = read('app/app.vue');
    expect(app).toContain('href: withTrailingSlash(l.href)');
    expect(app).toMatch(/'og:url' \? \{ \.\.\.m, content: withTrailingSlash\(m\.content\) \}/);
  });

  it.each([
    ['zh', zh, `${SITE}/`],
    ['en', en, `${SITE}/en/`],
  ])('%s 的 FB、LINE、X 分享網址以 / 結尾', (_l, meta, url) => {
    const s = buildShareUrls(meta);
    expect(s.fb).toContain(`&href=${url}&redirect_uri=${url}`);
    for (const u of [s.fb, s.twitter, s.linePc, s.lineMob]) expect(u.endsWith(url)).toBe(true);
  });
});
