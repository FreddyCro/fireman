// 中英文文案（app/locales/{zh,en}/）：中文為主，英文只能有中文有的 key（缺的執行時用中文補），英文不能殘留中文
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const dir = (lang: string) => resolve(__dirname, '../app/locales', lang);
const load = (lang: string, file: string) => JSON.parse(readFileSync(resolve(dir(lang), file), 'utf8'));
const files = readdirSync(dir('zh')).filter((f) => f.endsWith('.json'));

/** 物件的 key 結構（陣列只比「是陣列」，長度可以不同，例如標題斷行數） */
const shape = (v: unknown): unknown =>
  Array.isArray(v)
    ? 'array'
    : v && typeof v === 'object'
      ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)]))
      : typeof v;

/** 所有字串值，_ 開頭的備註 key 除外 */
const strings = (v: unknown, path = ''): [string, string][] =>
  typeof v === 'string'
    ? [[path, v]]
    : v && typeof v === 'object'
      ? Object.entries(v)
          .filter(([k]) => !k.startsWith('_'))
          .flatMap(([k, x]) => strings(x, `${path}.${k}`))
      : [];

describe('文案中英對照', () => {
  it('英文與中文的檔案相同', () => {
    expect(readdirSync(dir('en')).filter((f) => f.endsWith('.json')).sort()).toEqual([...files].sort());
  });

  it.each(files)('%s 英文沒有中文以外的 key、型別一致', (file) => {
    expect(shape(load('zh', file))).toMatchObject(shape(load('en', file)) as object);
  });

  it.each(files)('%s 英文不用空字串佔位（缺翻譯就不要填，讓中文補上）', (file) => {
    const zhStrings = new Map(strings(load('zh', file)));
    // 陣列是整段替換、不逐項補中文，陣列裡的空字串是刻意的（例如英文不用中文 SVG），不檢查
    const blanks = strings(load('en', file)).filter(
      ([path, s]) => s === '' && zhStrings.get(path) && !/\.\d+(\.|$)/.test(path),
    );
    expect(blanks).toEqual([]);
  });

  it.each(files)('%s 英文沒有殘留中文', (file) => {
    const leftovers = strings(load('en', file)).filter(([, s]) => /\p{Script=Han}/u.test(s));
    expect(leftovers).toEqual([]);
  });

  it.each(['zh', 'en'])('%s：hero 殉職名單筆數與人數（中文「27名」）一致', (lang) => {
    const total = Number.parseInt(load('zh', 'section-hero.json').count[0]);
    expect(load(lang, 'section-hero.json').roll.names).toHaveLength(total);
  });

  // #129：英文人名每個詞、連字號後的音節首字母都大寫（Chan Neng-Chieh，不是 Chan Neng-chieh）
  it('en：hero 殉職名單與開頭兩段內文的人名，連字號後首字母大寫', () => {
    const hero = load('en', 'section-hero.json');
    const names: string[] = hero.roll.names.map((n: { name: string }) => n.name);
    for (const name of names) expect(name).toMatch(/^[A-Z][a-z]+( [A-Z][a-z]+(-[A-Z][a-z]+)?)+$/);
    expect(hero.mask).toContain('Chan Neng-Chieh');
    expect(hero.victim).toContain('Chan Neng-Chieh');
  });

  // #128（設計稿 1-3，使用者 1222 確認）：開頭事件日期中英文同格式，字級同內文（樣式見 Hero.scss __incident-date）
  it.each(['zh', 'en'])('%s：開頭事件日期是「2026.1.21」', (lang) => {
    expect(load(lang, 'section-hero.json').incident.date).toBe('2026.1.21');
  });

  // #129（使用者 1222 確認）：其他章節提到殉職者時，寫法要和 hero 名單一致；受訪者、記者等其他人名不在此限
  it('en：其他章節出現的殉職者名字，大小寫與 hero 名單一致', () => {
    const names: string[] = load('en', 'section-hero.json').roll.names.map((n: { name: string }) => n.name);
    for (const file of readdirSync(dir('en')).filter((f) => f.endsWith('.json') && f !== 'section-hero.json')) {
      const text = readFileSync(resolve(dir('en'), file), 'utf8');
      for (const name of names) {
        for (const [found] of text.matchAll(new RegExp(name, 'gi'))) expect(found, `${file}`).toBe(name);
      }
    }
  });
});
