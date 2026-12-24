import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { CASES as NO_TRAPPED } from '../app/utils/02.no-trapped/cases';
import { CASES as VIOLATION } from '../app/utils/03.violation/cases';
import { isMedia, placeFor, stageCount, stepAt, type CaseItem } from '../app/utils/case-story';
import zhNoTrapped from '../app/locales/zh/section-no-trapped.json';
import zhViolation from '../app/locales/zh/section-violation.json';
import enNoTrapped from '../app/locales/en/section-no-trapped.json';
import enViolation from '../app/locales/en/section-violation.json';

const PUBLIC = resolve(__dirname, '../public');

describe('stepAt', () => {
  it('中線還沒到圖上緣（負進度）停在第一張', () => {
    expect(stepAt(-0.5, 3)).toBe(0);
  });

  it('依進度平均切成幾段', () => {
    expect(stepAt(0, 3)).toBe(0);
    expect(stepAt(0.34, 3)).toBe(1);
    expect(stepAt(0.67, 3)).toBe(2);
  });

  it('走過圖下緣停在最後一張', () => {
    expect(stepAt(1, 3)).toBe(2);
    expect(stepAt(2, 2)).toBe(1);
  });
});

describe('案例版面與文案對應', () => {
  const sections = [
    { name: 'no-trapped', cases: NO_TRAPPED, copy: zhNoTrapped.cases as Record<string, { items: Record<string, unknown> }> },
    { name: 'violation', cases: VIOLATION, copy: zhViolation.cases as Record<string, { items: Record<string, unknown> }> },
  ];

  for (const { name, cases, copy } of sections) {
    for (const c of cases) {
      it(`${name}/${c.id}：每個 item 在中文文案都有對應`, () => {
        const items = copy[c.id]?.items ?? {};
        expect(Object.keys(items).sort()).toEqual(c.items.map((it) => it.id).sort());
      });

      it(`${name}/${c.id}：至少一個會 active 的素材`, () => {
        expect(c.items.some(isMedia)).toBe(true);
      });

      it(`${name}/${c.id}：引用的圖（含英文版 en.src）都在 public/`, () => {
        const paths = c.items.flatMap((it) => {
          if (it.kind === 'doc') return [it.src, it.focus];
          if (it.kind === 'steps') return it.srcs;
          if (it.kind === 'photo') return [it.src, ...(it.en ? [it.en.src] : []), ...(it.arrows ?? []).map((a) => a.src)];
          return [];
        });
        // 焦點圖檔名帶 _pcpad 的（屏東 pic0103b、pic0105a-focus）也是三載具共用，路徑照寫，不用另外補後綴
        expect(paths.filter((p) => !existsSync(resolve(PUBLIC, `.${p}`)))).toEqual([]);
      });
    }
  }
});

// 設計師回饋 #137（FEEDBACK_1223 第 41、101 列）：明揚案件手機版放大時沒換成資訊聚焦的焦點圖（「還是沒有」）。
// 原因是 cause、sds 兩張標了 focusPcPadOnly，mob 把焦點圖 display: none。改成三載具都換焦點圖，不再有 mob 例外。
describe('#137 文件焦點圖三載具都換', () => {
  const vue = readFileSync(resolve(__dirname, '../app/components/ui/CaseStory.vue'), 'utf8');
  const scss = readFileSync(resolve(__dirname, '../app/components/ui/CaseStory.scss'), 'utf8');

  it('屏東 cause、sds active 時換上焦點圖（沒有 mob 例外的旗標）', () => {
    const pingtung = VIOLATION.find((c) => c.id === 'pingtung')!;
    const docs = pingtung.items.filter((it) => it.kind === 'doc');
    expect(docs.map((d) => d.id)).toEqual(expect.arrayContaining(['cause', 'sds']));
    for (const d of docs) expect(d).not.toHaveProperty('focusPcPadOnly');
  });

  it('CaseStory 不再在 mob 把焦點圖藏起來', () => {
    expect(vue).not.toMatch(/case-story__img--pcpad/);
    expect(scss).not.toMatch(/&__img--pcpad/);
  });
});

// 設計師回饋（FEEDBACK_1223 第 47 列）敬鵬案件三照片 03（排風管穿洞）：改成兩階段切換，
// 捲到照片一半前是原圖，過半才壓暗（黑 45%）並出現疊字、箭頭（同延燒路徑圖 steps 換圖的時機）；
// 英文疊字精簡、句首大寫、不加句號；字級固定（不隨照片縮放）；箭頭位置微調，mob 另有位置。
describe('#47 照片兩階段切換（敬鵬 03 排風管照）', () => {
  const taoyuan = VIOLATION.find((c) => c.id === 'taoyuan')!;
  const ducts = taoyuan.items.find((it) => it.id === 'ducts') as Extract<CaseItem, { kind: 'photo' }>;
  const vue = readFileSync(resolve(__dirname, '../app/components/ui/CaseStory.vue'), 'utf8');
  const scss = readFileSync(resolve(__dirname, '../app/components/ui/CaseStory.scss'), 'utf8');

  it('stageCount：steps 依圖數、兩階段照片 2、其他 1', () => {
    expect(stageCount({ kind: 'steps', id: 's', srcs: ['a', 'b', 'c'], ratio: '1/1' })).toBe(3);
    expect(stageCount({ kind: 'photo', id: 'p', src: 'a', ratio: '1/1', reveal: {} })).toBe(2);
    expect(stageCount({ kind: 'photo', id: 'p', src: 'a', ratio: '1/1' })).toBe(1);
    expect(stageCount({ kind: 'heading', id: 'h' })).toBe(1);
  });

  it('placeFor：pc 套 en；mob 以 pc 為底再套 mob、mob.en', () => {
    const o = { x: 1, y: 2, en: { x: 3 }, mob: { y: 4, en: { x: 5 } } };
    expect(placeFor(o, 'zh')).toMatchObject({ pc: { x: 1, y: 2 }, mob: { x: 1, y: 4 } });
    expect(placeFor(o, 'en')).toMatchObject({ pc: { x: 3, y: 2 }, mob: { x: 5, y: 4 } });
    expect(placeFor({ x: 1, y: 2 }, 'en')).toMatchObject({ pc: { x: 1, y: 2 }, mob: { x: 1, y: 2 } });
  });

  it('排風管照：第二階段壓暗黑 45%，疊字固定字級、以文字中心定位，mob 另有位置', () => {
    expect(ducts.reveal).toEqual({ dim: 0.45 });
    expect(ducts.overlayText).toMatchObject({ fixed: true });
    expect(ducts.overlayText?.mob).toBeDefined();
    expect(ducts.arrows).toHaveLength(2);
    for (const a of ducts.arrows!) expect(a.mob).toBeDefined();
  });

  it('英文疊字精簡、句首大寫、無句號，兩行（換行在 ducts 後）；中文不變', () => {
    const en = enViolation.cases.taoyuan.items.ducts.overlay;
    expect(en).toBe('Ventilation ducts\nbreached fire barriers');
    expect(zhViolation.cases.taoyuan.items.ducts.overlay).toBe('排風管穿洞破壞防火區劃');
  });

  it('CaseStory：兩階段照片換階段、壓暗層、疊字箭頭第二階段才出現', () => {
    expect(vue).toMatch(/stageCount\(/);
    expect(vue).toMatch(/case-story__dim/);
    expect(vue).toMatch(/case-story__frame--reveal/);
    expect(scss).toMatch(/&__frame--on/);
  });

  it('固定字級（設計稿 1223）：英文 18/26 字距 0；中文 pc/pad 20/32、mob 18/28，字距 5%；Medium', () => {
    const start = scss.indexOf('&__overlay--fixed {');
    expect(start).toBeGreaterThan(-1);
    const block = scss.slice(start, scss.indexOf('\n  }', start));
    expect(block).toMatch(/font-size:\s*18px;[\s\S]*line-height:\s*calc\(28 \/ 18\)/);
    expect(block).toMatch(/letter-spacing:\s*0\.05em/);
    expect(block).toMatch(/rwd-min\('tablet'\)\s*\{\s*font-size:\s*20px;\s*line-height:\s*calc\(32 \/ 20\)/);
    expect(block).toMatch(/&:lang\(en\)\s*\{[^}]*font-size:\s*18px;[^}]*line-height:\s*calc\(26 \/ 18\);[^}]*letter-spacing:\s*0;/);
    expect(block).toMatch(/font-weight:\s*500/);
  });
});

// 設計師回饋（FEEDBACK_1223 第 48 列）敬鵬案件三照片 04（排風管穿出室外）：同 03 改兩階段切換，但不壓暗；
// 疊字改黑色粗體、字級固定，靠照片左上角定位；中文斷成兩行，英文精簡、無句號，依載具換行（pc 三行、mob 四行）；
// 英文版不再另用天空加高的照片（1223 稿中英文同一張）；箭頭位置微調、移到字下方不擋字，mob 另有位置。
describe('#48 照片兩階段切換（敬鵬 04 外牆照）', () => {
  const taoyuan = VIOLATION.find((c) => c.id === 'taoyuan')!;
  const outside = taoyuan.items.find((it) => it.id === 'outside') as Extract<CaseItem, { kind: 'photo' }>;
  const vue = readFileSync(resolve(__dirname, '../app/components/ui/CaseStory.vue'), 'utf8');
  const scss = readFileSync(resolve(__dirname, '../app/components/ui/CaseStory.scss'), 'utf8');

  it('兩階段、不壓暗；中英文同一張照片', () => {
    expect(outside.reveal).toEqual({});
    expect(stageCount(outside)).toBe(2);
    expect(outside.en).toBeUndefined();
    expect(outside.src).toBe('/img/violation/pic0205.jpg');
  });

  // #139／#48：「中文版的素材也需重出（無樹葉、底色斷層）」「中英文全載具素材重出」。
  // 1222 交件的乾淨版（上方多 92px 天空、沒有左上角樹葉和頂端白邊）原本只給英文用，改成中英文共用 pic0205，
  // 英文專用的 pic0205_en 從 public 與 assets-src 移除
  it('照片換成 1222 乾淨版（800×1184），pic0205_en 已移除', async () => {
    expect(outside.ratio).toBe('800/1184');
    for (const ext of ['jpg', 'webp']) {
      const { width, height } = await sharp(resolve(PUBLIC, `img/violation/pic0205.${ext}`)).metadata();
      expect([width, height]).toEqual([800, 1184]);
      expect(existsSync(resolve(PUBLIC, `img/violation/pic0205_en.${ext}`))).toBe(false);
    }
    const src = resolve(__dirname, '../assets-src/img/violation');
    expect(existsSync(resolve(src, 'pic0205_en.jpg'))).toBe(false);
    const manifest = JSON.parse(readFileSync(resolve(__dirname, '../assets-src/optimize-manifest.json'), 'utf8'));
    expect(manifest['violation/pic0205_en']).toBeUndefined();
  });

  // 1223 稿仍是舊照片（400×546、mob 262×357.6）；新照片上方多 46 設計 px（mob 30.13），疊字、箭頭跟著往下移，
  // 留在建築物的同一個位置：百分比 × 新照片高 ＝ 稿上 y ＋ 位移
  it('疊字、箭頭照稿位置換算到加高的照片（往下移 46 / 30.13 設計 px）', () => {
    const pc = { w: 400, h: 592, dy: 46 };
    const mob = { w: 262, h: (262 * 1184) / 800, dy: (46 * 262) / 400 };
    // [語系, 載具, 稿上文字 (x, y), 稿上箭頭 (x, y)]；mob 箭頭 y 稿上是 70、119.8，設計師回饋（12/24）上移；
    // mob 文字的 y ＝ 箭頭上緣（文字塊固定停在它上方 11px，見 __overlay--start），所以兩個 y 相同
    const design = [
      ['zh', pc, [36, 19], [59, 88]],
      ['en', pc, [30, 17], [57.9, 105]],
      ['zh', mob, [20, 53.6], [38, 53.6]],
      ['en', mob, [20, 94], [35, 94]],
    ] as const;
    for (const [locale, dev, text, arrow] of design) {
      const key = dev === pc ? 'pc' : 'mob';
      const t = placeFor(outside.overlayText!, locale)[key];
      const a = placeFor(outside.arrows![0]!, locale)[key];
      expect((t.x / 100) * dev.w).toBeCloseTo(text[0], 0);
      expect((t.y / 100) * dev.h).toBeCloseTo(text[1] + dev.dy, 0);
      expect((a.x / 100) * dev.w).toBeCloseTo(arrow[0], 0);
      expect((a.y / 100) * dev.h).toBeCloseTo(arrow[1] + dev.dy, 0);
    }
  });

  it('疊字：固定字級、黑色粗體、以左上角定位；英文依載具給換行寬（pc 244、mob 180 px）', () => {
    expect(outside.overlayText).toMatchObject({ fixed: true, ink: true, origin: 'start' });
    const zh = placeFor(outside.overlayText!, 'zh');
    const en = placeFor(outside.overlayText!, 'en');
    expect(zh.pc.wrap).toBeUndefined();
    expect(en.pc.wrap).toBe(244);
    expect(en.mob.wrap).toBe(180);
    // mob 稿另排
    expect(zh.mob).not.toEqual(zh.pc);
    expect(en.mob.y).not.toBe(en.pc.y);
  });

  it('箭頭在字下方：箭頭上緣低於文字上緣，mob 另有位置', () => {
    expect(outside.arrows).toHaveLength(1);
    const a = outside.arrows![0]!;
    expect(a.mob).toBeDefined();
    // 稿上標註箭頭顏色 #000000（原本 #404040）
    const svg = readFileSync(resolve(PUBLIC, `.${a.src}`), 'utf8');
    expect(svg).not.toMatch(/#404040/);
    expect(svg).toMatch(/fill="#000"/);
    for (const locale of ['zh', 'en']) {
      const arrow = placeFor(a, locale);
      const text = placeFor(outside.overlayText!, locale);
      expect(arrow.pc.y).toBeGreaterThan(text.pc.y + 10);
      // mob 文字以箭頭上緣為基準往上長，間距才不會隨照片縮放改變
      expect(text.mob.y).toBe(arrow.mob.y);
    }
  });

  it('文案：中文斷成兩行；英文精簡、無句號', () => {
    expect(zhViolation.cases.taoyuan.items.outside.overlay).toBe('破壞防火區劃的\n排風管穿出室外');
    expect(enViolation.cases.taoyuan.items.outside.overlay).toBe(
      'Ventilation ducts extended outside through damaged fire barriers',
    );
  });

  it('CaseStory：換行寬以 px 給 --at-wrap、左上角定位、黑字的 class', () => {
    expect(vue).toMatch(/--at-wrap\$\{suffix\}/);
    expect(vue).toMatch(/case-story__overlay--ink/);
    expect(vue).toMatch(/case-story__overlay--start/);
  });

  it('黑字疊字（設計稿 1223）：#000；中文 Noto Sans TC Bold，英文 Noto Sans SemiBold；左上角定位不位移', () => {
    const block = (sel: string) => {
      const start = scss.indexOf(`&__overlay--${sel} {`);
      expect(start).toBeGreaterThan(-1);
      return scss.slice(start, scss.indexOf('\n  }', start));
    };
    const ink = block('ink');
    expect(ink).toMatch(/color:\s*#000;/);
    expect(ink).toMatch(/font-weight:\s*700;/);
    expect(ink).toMatch(/&:lang\(en\)\s*\{[^}]*font-weight:\s*600;/);
    const start = block('start');
    // mob：文字塊下緣停在 y 上方 11px；pc/pad：y 是左上角
    expect(start).toMatch(/transform:\s*translateY\(calc\(-100% - 11px\)\);/);
    expect(start).toMatch(/rwd-min\('tablet'\)\s*\{[^}]*transform:\s*none;/);
    expect(start).toMatch(/white-space:\s*pre-line;/);
    expect(start).toMatch(/width:\s*var\(--at-wrap-mob, auto\)/);
  });
});

describe('素材欄寬度（CaseStory.scss）', () => {
  const scss = readFileSync(resolve(__dirname, '../app/components/ui/CaseStory.scss'), 'utf8');
  // .case-story 根規則裡某個 rwd-min 區塊的內容（括號配對取出）
  const rootBlock = (bp: string) => {
    const root = scss.indexOf('.case-story {');
    const start = scss.indexOf(`@include rwd-min('${bp}') {`, root);
    let depth = 0;
    for (let i = scss.indexOf('{', start); i < scss.length; i++) {
      if (scss[i] === '{') depth++;
      else if (scss[i] === '}' && --depth === 0) return scss.slice(start, i + 1);
    }
    return '';
  };

  it('#138 pad：放大後（active＝素材欄滿寬）600，平常 400', () => {
    const pad = rootBlock('tablet');
    expect(pad).toMatch(/--list-w:\s*600px/);
    expect(pad).toMatch(/--w-idle:\s*400px/);
  });

  it('pc 維持 500 欄（放大後 500）', () => {
    expect(rootBlock('pc')).toMatch(/--list-w:\s*500px/);
  });

  // 設計師回饋（FEEDBACK_1222 第 16、43、45 列）「案件區尾端底部沒有完全對齊」：收尾時左欄底＝list 底，
  // 最後一張 active 的 margin-bottom 20 讓左欄比右欄低 20；pc 去掉，區塊下方 80 → 100 補回原本距離
  it('pc 收尾齊底：最後一張 active 不留下邊距，案件區下方 100', () => {
    const pc = rootBlock('pc');
    expect(pc).toMatch(/margin-bottom:\s*100px/);
    expect(scss).toMatch(
      /&__item--active:last-child\s*\{\s*@include rwd-min\('pc'\)\s*\{\s*margin-bottom:\s*0;?\s*\}\s*\}/,
    );
  });

  // 使用者決定（1222）：情境圖（屏東溫度計、桃園延燒路徑）pad 放大後也 600；pc 維持 400
  it('#138 情境圖：pad 放大後 600、pc 400，steps 用這個變數', () => {
    expect(rootBlock('tablet')).toMatch(/--w-steps-active:\s*600px/);
    expect(rootBlock('pc')).toMatch(/--w-steps-active:\s*400px/);
    expect(scss).toMatch(/--w-active:\s*var\(--w-steps-active\)/);
  });

  // 設計師回饋（12/24）：三個案件文件上方那行字，中文 mob 靠左、pad 與 pc 置中（案件一 pc 原本靠左）；英文都靠左
  it('文件標題：中文 mob 靠左、pad 以上置中，英文都靠左', () => {
    const block = scss.match(/\r?\n {2}&__doc-title \{[\s\S]*?\n {2}\}/)?.[0] ?? '';
    // mob（最外層）靠左，置中只出現在 tablet 以上
    expect(block.slice(0, block.indexOf('@include'))).toMatch(/text-align:\s*left/);
    expect(block.match(/text-align:\s*center/g)).toHaveLength(1);
    expect(block).toMatch(/@include rwd-min\('tablet'\)\s*\{\s*text-align:\s*center;?\s*\}/);
    expect(block).toMatch(/&:lang\(en\)\s*\{[^}]*text-align:\s*left/);
    // 沒有個別案件自己的對齊
    expect(block.slice(block.indexOf('.case-story--'))).not.toMatch(/text-align/);
  });

  // 設計師回饋（12/24）：中文 mob 文件標題兩行接成一段（明揚、敬鵬），pad、pc 仍是兩行；只有明揚的日期前空一格
  it('文件標題兩行：只有中文 mob 接成一段，明揚日期前空一格、敬鵬不空', () => {
    const block = scss.match(/\r?\n {2}&__doc-line \{[\s\S]*?\n {2}\}/)?.[0] ?? '';
    expect(block).toMatch(/^\s*&__doc-line \{\s*display:\s*block/);
    expect(block).toMatch(
      /\n {4}&:not\(:lang\(en\)\)\s*\{\s*@include rwd-max\('tablet'\)\s*\{\s*display:\s*inline;?\s*\}\s*\}/,
    );
    expect(block.match(/display:\s*inline/g)).toHaveLength(1);
    expect(block).toMatch(
      /\.case-story--pingtung &:not\(:lang\(en\)\):not\(:first-child\)::before\s*\{\s*@include rwd-max\('tablet'\)\s*\{\s*content:\s*' '/,
    );
    expect(block.match(/content:/g)).toHaveLength(1);
  });
});

// 設計師回饋（12/24）：案件內文的粗體全部取消（中文屏東、英文台中大雅），中英文整段同一字重
describe('案件內文不用粗體', () => {
  const copies = { zhNoTrapped, zhViolation, enNoTrapped, enViolation };

  for (const [name, copy] of Object.entries(copies)) {
    it(`${name}：body 沒有 ** 標記`, () => {
      const bodies = Object.values(copy.cases as Record<string, { body: string }>).map((c) => c.body);
      expect(bodies.length).toBeGreaterThan(0);
      for (const body of bodies) expect(body).not.toContain('**');
    });
  }

  it('CaseStory 內文直接輸出，沒有 <strong>', () => {
    const vue = readFileSync(resolve(__dirname, '../app/components/ui/CaseStory.vue'), 'utf8');
    expect(vue).toContain('<p class="case-story__body">{{ copy.body }}</p>');
    expect(vue).not.toMatch(/<strong/);
  });
});
