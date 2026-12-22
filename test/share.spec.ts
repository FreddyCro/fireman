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

// 設計師回饋 #144（1222）：SEO 標題、描述、關鍵字照交件文案。app.vue 的 useSeoMeta 直接用整串，
// 沒有 titleTemplate 自動加後綴，所以 json 裡的值就是最終 <title>／og:title／twitter:title。
const seo: Record<string, { metaTitle: string; metaDesc: string; metaKeywords: string }> = {
  zh: {
    metaTitle: '消防員之死 火場救災致命環節 | 專題 | 聯合報',
    metaDesc:
      '培訓消防員不易，生命更是可貴，從管理制度到一線的現場救援，台灣應廣泛推行以消防員「生命安全」為首要準則。',
    metaKeywords: '消防員,殉職,大火,工廠,倉庫,無人受困,人力短缺,違章工廠,人力佈署,消防分隊,聯合報',
  },
  en: {
    metaTitle: 'Firefighter Deaths: The System Behind the Risks | United Daily News',
    metaDesc:
      'Training firefighters takes time and effort, and their lives are invaluable. Taiwan should make firefighter safety the top priority, from institutional policies to frontline rescue operations.',
    metaKeywords:
      'Firefighters, line-of-duty deaths, major fires, factories, warehouses, no one trapped, staffing shortages, illegal factories, personnel deployment, fire stations, United Daily News',
  },
};

describe('SEO 文案', () => {
  it.each(['zh', 'en'])('%s 的 metaTitle、metaDesc、metaKeywords 照交件文案', (lang) => {
    const meta = loadMeta(lang);
    expect(meta.metaTitle).toBe(seo[lang]!.metaTitle);
    expect(meta.metaDesc).toBe(seo[lang]!.metaDesc);
    expect(meta.metaKeywords).toBe(seo[lang]!.metaKeywords);
  });
});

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
