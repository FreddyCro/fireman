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

  // 核稿（12/24）：名單日期統一為離世日期（詹能傑、林尉熙和事件發生日不同天）；謝君杰的「杰」不是「傑」
  it.each([
    ['詹能傑', '-2026/1/22 (41歲)', 'Chan Neng-Chieh', 'Jan. 22, 2026 · Age 41'],
    ['林尉熙', '-2018/5/6 (22歲)', 'Lin Wei-Hsi', 'May 6, 2018 · Age 22'],
    ['陳鳳翔', '-2015/1/20 (26歲)', 'Chen Feng-Hsiang', 'Jan. 20, 2015 · Age 26'],
    ['陳彥茗', '-2015/1/20 (22歲)', 'Chen Yen-Ming', 'Jan. 20, 2015 · Age 22'],
    ['蔡長融', '-2015/1/20 (21歲)', 'Tsai Chang-Jung', 'Jan. 20, 2015 · Age 21'],
    ['張桂彰', '-2015/1/20 (22歲)', 'Chang Kuei-Chang', 'Jan. 20, 2015 · Age 22'],
    ['曾重仁', '-2015/1/20 (27歲)', 'Tseng Chung-Jen', 'Jan. 20, 2015 · Age 27'],
    ['謝君杰', '-2015/1/20 (29歲)', 'Hsieh Chun-Chieh', 'Jan. 20, 2015 · Age 29'],
  ])('hero 殉職名單離世日期：%s', (zhName, zhDate, enName, enDate) => {
    const zhNames: { name: string; date: string }[] = load('zh', 'section-hero.json').roll.names;
    const enNames: { name: string; date: string }[] = load('en', 'section-hero.json').roll.names;
    const i = zhNames.findIndex((n) => n.name === zhName);
    expect(zhNames[i]).toEqual({ name: zhName, date: zhDate });
    // 兩版順序相同，同一個位置就是同一個人
    expect(enNames[i]).toEqual({ name: enName, date: enDate });
  });

  it('hero 殉職名單：每個人中英文的日期、年齡相同，由新到舊排', () => {
    const parse = (lang: string) =>
      (load(lang, 'section-hero.json').roll.names as { date: string }[]).map(({ date }) => {
        const zh = date.match(/^-(\d+)\/(\d+)\/(\d+) \((\d+)歲\)$/);
        if (zh) return zh.slice(1).map(Number);
        const en = date.match(/^([A-Z][a-z]{2})\.? (\d+), (\d+) · Age (\d+)$/);
        if (!en) throw new Error(`日期格式不對：${date}`);
        const month = 'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(en[1]!) / 3 + 1;
        return [Number(en[3]), month, Number(en[2]), Number(en[4])];
      });
    const zh = parse('zh');
    expect(parse('en')).toEqual(zh);
    const days = zh.map(([y, m, d]) => y! * 10000 + m! * 100 + d!);
    expect(days).toEqual([...days].sort((a, b) => b - a));
  });

  // #129：英文人名每個詞、連字號後的音節首字母都大寫（Chan Neng-Chieh，不是 Chan Neng-chieh）
  it('en：hero 殉職名單與開頭兩段內文的人名，連字號後首字母大寫', () => {
    const hero = load('en', 'section-hero.json');
    const names: string[] = hero.roll.names.map((n: { name: string }) => n.name);
    for (const name of names) expect(name).toMatch(/^[A-Z][a-z]+( [A-Z][a-z]+(-[A-Z][a-z]+)?)+$/);
    expect(hero.mask).toContain('Chan Neng-Chieh');
    expect(hero.victim).toContain('Chan Neng-Chieh');
  });

  // 1223 #119：日期併進開頭第一句，不再有單獨一行的日期（取代 1222 #128 的 incident.date）
  it.each([
    ['zh', '2026年1月21日，'],
    ['en', 'On Jan. 21, 2026, '],
  ])('%s：開頭事件第一句以日期開頭，沒有單獨的日期欄位', (lang, head) => {
    const { incident } = load(lang, 'section-hero.json');
    expect(incident.body.startsWith(head)).toBe(true);
    expect(incident).not.toHaveProperty('date');
  });

  // 1223 #154（含 #121）：受訪者人名連字號後首字母也大寫（Cheng Shao-Shu、Lin Chang-Chih），張博士一律 Ray Hsienho Chang
  it('en：受訪者人名連字號後首字母大寫，不再有舊拼法', () => {
    const text = readdirSync(dir('en'))
      .filter((f) => f.endsWith('.json'))
      .map((f) => readFileSync(resolve(dir('en'), f), 'utf8'))
      .join('\n');
    expect(text).not.toMatch(/Shao-shu|Chang-chih|Chang Hsien-ho/);
    expect(text).toContain('Cheng Shao-Shu');
    expect(text).toContain('Lin Chang-Chih');
    const duties: string[] = load('en', 'section-manpower.json').duties.body;
    expect(duties.some((p) => p.startsWith('Given the staffing shortage, Cheng said'))).toBe(true);
  });

  // 設計師回饋（12/24）：記者 Yang Chan-Hua 也要大寫，規則擴大到所有人名（姓＋名-名，例如 Li Pin-Cheng）
  it('en：所有人名連字號後首字母大寫', () => {
    for (const file of readdirSync(dir('en')).filter((f) => f.endsWith('.json'))) {
      const text = readFileSync(resolve(dir('en'), file), 'utf8');
      expect(text.match(/\b[A-Z][a-z]+ [A-Z][a-z]+-[a-z]+\b/g) ?? [], file).toEqual([]);
    }
    expect(load('en', 'section-no-trapped.json')).toSatisfy((c) => JSON.stringify(c).includes('Yang Chan-Hua'));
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
