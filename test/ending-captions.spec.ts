// 尾聲照片拼貼的圖說（設計師回饋 1223 #59「中文版加上圖說」）：文字在 locales 的 captions，以 id 對應 collage.ts
import { describe, expect, it } from 'vitest';
import en from '../app/locales/en/section-ending.json';
import zh from '../app/locales/zh/section-ending.json';
import { CAPTION, HERO, PHOTOS } from '../app/utils/05.ending/collage';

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
});
