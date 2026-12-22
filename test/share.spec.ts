// 頁首（NmdHeaderShare）、頁尾（NmdShare）的分享網址：由 locales/{zh,en}/meta.json 的 metaURL 組出來。
// metaURL 空著時三個分享鈕都分享不到網址（FB 的 href=、LINE 的 url= 都是空的），所以鎖住它跟正式站網址一致。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildShareUrls } from '../app/utils/share';

const root = resolve(__dirname, '..');
const loadMeta = (lang: string) =>
  JSON.parse(readFileSync(resolve(root, 'app/locales', lang, 'meta.json'), 'utf8'));

/** 正式站網址：.env.production.example 的 NUXT_URL（deploy-gh.sh 部署 production 時用的就是這份） */
const productionUrl = readFileSync(resolve(root, '.env.production.example'), 'utf8').match(
  /^NUXT_URL=(.+)$/m,
)?.[1]?.trim();

const expected: Record<string, string | undefined> = {
  zh: productionUrl,
  en: productionUrl && `${productionUrl}en/`,
};

describe('分享網址', () => {
  it('.env.production.example 有正式站網址，且以 / 結尾', () => {
    expect(productionUrl).toMatch(/^https:\/\/.+\/$/);
  });

  it.each(['zh', 'en'])('%s 的 metaURL 是正式站網址', (lang) => {
    expect(loadMeta(lang).metaURL).toBe(expected[lang]);
  });

  it.each(['zh', 'en'])('%s 的 FB、LINE、X 分享網址都帶到 metaURL', (lang) => {
    const meta = loadMeta(lang);
    const url = encodeURI(meta.metaURL);
    const share = buildShareUrls(meta);

    expect(share.fb).toContain(`href=${url}&redirect_uri=${url}`);
    expect(share.linePc).toBe(`https://social-plugins.line.me/lineit/share?url=${url}`);
    expect(share.lineMob).toBe(`https://line.naver.jp/R/msg/text/?${url}`);
    expect(share.twitter.endsWith(`%0D%0A%0D%0A${url}`)).toBe(true);
  });
});
