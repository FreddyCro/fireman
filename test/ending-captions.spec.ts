// 尾聲照片拼貼的圖說（設計師回饋 1223 #59「中文版加上圖說」）：文字在 locales 的 captions，以 id 對應 collage.ts
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import en from '../app/locales/en/section-ending.json';
import zh from '../app/locales/zh/section-ending.json';
import { CAPTION, HERO, LAYOUTS, PHOTOS } from '../app/utils/05.ending/collage';

const ids = [HERO.id, ...PHOTOS.map((p) => p.id)];

describe('尾聲照片圖說', () => {
  it('中文：每張照片（含大圖）都有一則圖說，id 不重複、都對得到照片', () => {
    const capIds = zh.captions.map((c) => c.id);
    expect(new Set(capIds).size).toBe(capIds.length);
    expect([...capIds].sort()).toEqual([...ids].sort());
    for (const c of zh.captions) expect(c.text.trim()).not.toBe('');
  });

  it('中文：照稿的圖說文字', () => {
    const text = Object.fromEntries(zh.captions.map((c) => [c.id, c.text]));
    expect(text).toEqual({
      hero: '2023.9.22 屏東明揚大火',
      rest: '2018.4.28 敬鵬大火',
      search: '2021.10.14 城中城大火',
      meifu: '2021.10.14 城中城大火',
      funeral: '2019.10.15 台中消防員公祭',
      sleep: '2021.10.14 城中城大火',
      quanzhou: '台北泉州路口火警',
      luzhou: '新北蘆洲區火警',
      search2: '2021.10.14 城中城大火',
      feili: '2024.9.10 高雄火警',
      sleep2: '2021.10.14 城中城大火',
      gear: '2018.4.28 敬鵬大火',
    });
  });

  it('英文稿沒有圖說：英文給空陣列，整段蓋掉中文（不會用中文補上）', () => {
    expect(en.captions).toEqual([]);
  });

  it('pc／pad 左內距照稿：多半 0、少數 6，貼齊視窗左緣的蘆洲 16；mob 一律 16', () => {
    const pad = Object.fromEntries([HERO, ...PHOTOS].map((p) => [p.id, p.captionPad ?? 0]));
    expect(pad).toMatchObject({ hero: 0, rest: 6, meifu: 6, funeral: 6, luzhou: 16, search: 0, gear: 0 });
    expect(CAPTION).toEqual({ lineHeight: 20, mobPad: 16, mobBelow: 8 });
  });

  // 設計師回饋（12/24）iPhone SE：照片間距隨視窗寬縮，圖說固定 20px 高會被下一張照片壓到
  it('mob：圖說高不超過照片間距，字放得下；pad、pc 維持 20px', () => {
    const scss = readFileSync(resolve(__dirname, '../app/components/05.ending/Ending.scss'), 'utf8').replaceAll('\r\n', '\n');
    const block = scss.match(/\n {2}&__caption \{[\s\S]*?\n {2}\}/)![0];
    const vw = Number(block.match(/line-height: min\(var\(--cap-lh\), ([\d.]+)vw\)/)![1]);
    expect(block).toMatch(/rwd-min\('tablet'\) \{[^}]*line-height: var\(--cap-lh\)/);
    const { frame, stack } = LAYOUTS.mob;
    for (const w of [320, 360, 375, 390, 414, 430, 767]) {
      const h = Math.min(CAPTION.lineHeight, (vw / 100) * w);
      expect(h, `${w}`).toBeGreaterThanOrEqual(13);
      for (let i = 1; i < stack.length; i++) {
        const gap = ((stack[i]!.y - stack[i - 1]!.y - stack[i - 1]!.h) / frame.w) * w;
        expect(h, `${w} ${stack[i]!.id}`).toBeLessThanOrEqual(gap);
      }
    }
  });

  // 設計師回饋（12/24）iPhone SE：蘆洲那張在 Safari 被內容撐高，圖說往下掉、被下一張蓋住
  it('照片框高照版位給，不會被內容撐高', () => {
    const read = (f: string) => readFileSync(resolve(__dirname, '../app/components/05.ending', f), 'utf8').replaceAll('\r\n', '\n');
    const photo = read('Ending.scss').match(/\n {2}&__photo \{[\s\S]*?\n {2}\}/)![0];
    for (const bp of ['mob', 'pad', 'pc']) expect(photo).toContain(`height: var(--h-${bp});`);
    expect(photo).not.toContain('aspect-ratio');
    expect(read('Ending.scss')).toMatch(/&__photo-clip \{\n\s*position: absolute;\n\s*inset: 0;/);
    expect(read('Ending.vue')).toContain('vars[`--h-${bp}`] = pct(r.h, frame.h);');
  });
});
