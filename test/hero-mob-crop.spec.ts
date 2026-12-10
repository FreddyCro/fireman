// hero 橫式幻燈片的 mob 裁切版（scripts/assets/optimize.mjs DERIVED）：只在看到的畫面和整張橫式圖完全相同時才用。
// 1. 判斷：直式手機用裁切版，橫拿的手機（寬 < 768 也算 mob）、pad、pc 用整張
// 2. 幾何：用引擎的 stageCoverScale 算各種舞台下兩種設定看到的範圍（設計畫布座標），會用裁切版的都必須一樣
// 3. 像素：拿實際檔案裁出可見範圍逐像素比對（只差重新壓縮的雜訊），裁切或檔案換錯就會失敗
import { resolve } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { HERO_MOB_CROP_ASPECT, heroMobCrop, heroScene } from '../app/utils/01.hero/scene';
import { deviceOfWidth } from '../app/utils/get-device';
import { stageCoverScale } from '../app/utils/paper-scroll/scene';
import type { SpriteConfig } from '../app/utils/paper-scroll/types';

const WIDE = ['2-2', '3-1', '3-2', '3-3', '3-4', '3-5', '3-6'];
const spriteOf = (id: string, mobCrop: boolean) => heroScene('mob', 'zh', mobCrop).elements.find((e) => e.id === id)!.sprite;

/** cover: 'stage'、置中時，舞台看到的範圍（以格子中心為原點的設計畫布座標）：[左, 上, 右, 下] */
function visible(sprite: SpriteConfig, stage: { w: number; h: number }) {
  const s = stageCoverScale(sprite, stage, 'stage');
  const w = stage.w / s;
  const h = stage.h / s;
  return [-w / 2, -h / 2, w / 2, h / 2];
}

/** mob 的各種舞台：寬 320～767、寬高比 0.4（細長直式）～2.2（橫拿） */
const MOB_STAGES = [320, 360, 375, 390, 414, 430, 480, 540, 600, 700, 767].flatMap((w) =>
  [0.4, 0.46, 0.5, 0.5625, 0.6, 0.7, 0.75, 0.8, 1, 1.33, 1.78, 2.2].map((a) => ({ w, h: Math.round(w / a) })),
);

describe('要不要載 mob 裁切版', () => {
  it.each([
    [320, 568],
    [375, 667],
    [390, 844],
    [430, 932],
    [360, 800],
    [600, 800],
  ])('直式 %i×%i：用裁切版', (w, h) => {
    expect(heroMobCrop(deviceOfWidth(w), w, h)).toBe(true);
  });

  it.each([
    [667, 375],
    [740, 360],
    [568, 320],
    [700, 700],
    [767, 1000],
  ])('%i×%i（橫拿、方形、比 3:4 寬）：用整張', (w, h) => {
    expect(heroMobCrop(deviceOfWidth(w), w, h)).toBe(false);
  });

  it.each([
    [768, 1024],
    [1024, 1366],
    [1440, 900],
  ])('pad／pc %i×%i：用整張', (w, h) => {
    expect(heroMobCrop(deviceOfWidth(w), w, h)).toBe(false);
  });

  it('場景只有 mobCrop 時換成 _mob 檔，格子比例同 HERO_MOB_CROP_ASPECT', () => {
    for (const id of WIDE) {
      expect(spriteOf(id, false).src).toBe(`/img/hero/${id}.jpg`);
      expect(spriteOf(id, true).src).toBe(`/img/hero/${id}_mob.jpg`);
      const c = spriteOf(id, true);
      expect(c.cellW / c.cellH).toBeCloseTo(HERO_MOB_CROP_ASPECT);
      expect(c.cellH).toBe(spriteOf(id, false).cellH);
    }
  });
});

describe('幾何：會用裁切版的舞台，看到的範圍和整張橫式圖相同', () => {
  const full = spriteOf('3-1', false);
  const crop = spriteOf('3-1', true);
  const used = MOB_STAGES.filter((s) => heroMobCrop(deviceOfWidth(s.w), s.w, s.h));

  it('涵蓋到的舞台夠多（直式手機各種比例）', () => {
    expect(used.length).toBeGreaterThanOrEqual(40);
  });

  it.each(used.map((s) => [s.w, s.h]))('%i×%i', (w, h) => {
    const a = visible(full, { w, h });
    const b = visible(crop, { w, h });
    for (let i = 0; i < 4; i++) expect(b[i]).toBeCloseTo(a[i]!, 6);
    // 看到的範圍沒有超出裁切版（不會露出格子外）
    expect(b[0]).toBeGreaterThanOrEqual(-crop.cellW / 2 - 1e-6);
    expect(b[2]).toBeLessThanOrEqual(crop.cellW / 2 + 1e-6);
  });

  // 反證：比 3:4 寬的舞台若用裁切版，畫面會被放大（所以這些舞台不能用）
  it('比 3:4 寬的舞台用裁切版會不一樣（判斷有擋下來）', () => {
    const wider = MOB_STAGES.filter((s) => s.w / s.h > HERO_MOB_CROP_ASPECT + 1e-6);
    expect(wider.length).toBeGreaterThan(0);
    for (const s of wider) {
      expect(heroMobCrop(deviceOfWidth(s.w), s.w, s.h)).toBe(false);
      expect(visible(crop, s)[3]).toBeLessThan(visible(full, s)[3] - 1e-6);
    }
  });
});

describe('像素：實際檔案在可見範圍內一致', () => {
  const ROOT = resolve(__dirname, '../public');
  /** 依引擎的畫法（pixelRatio = 檔案寬 / cellW，來源高 = cellH × pixelRatio）裁出舞台看得到的部分，縮成舞台大小 */
  async function render(file: string, sprite: SpriteConfig, stage: { w: number; h: number }) {
    const img = sharp(resolve(ROOT, `.${file}`));
    const { width = 0 } = await img.metadata();
    const pr = width / sprite.cellW;
    const [l, t, r, b] = visible(sprite, stage).map((v) => v * pr);
    const cx = (sprite.cellW * pr) / 2;
    const cy = (sprite.cellH * pr) / 2;
    const left = Math.round(cx + l!);
    const top = Math.round(cy + t!);
    const region = { left, top, width: Math.round(cx + r!) - left, height: Math.round(cy + b!) - top };
    return img.extract(region).resize(stage.w, stage.h, { fit: 'fill' }).removeAlpha().raw().toBuffer();
  }

  // 最細長、常見手機、剛好 3:4（裁切版整張寬度都看得到，邊緣最容易露餡）
  const STAGES = [
    { w: 320, h: 800 },
    { w: 390, h: 844 },
    { w: 600, h: 800 },
    { w: 767, h: 1023 },
  ];

  it.each(WIDE.flatMap((id) => ['jpg', 'webp'].map((ext) => [id, ext])))(
    '%s.%s',
    async (id, ext) => {
      const full = spriteOf(id!, false);
      const crop = spriteOf(id!, true);
      const swap = (src: string) => src.replace(/\.jpg$/, `.${ext}`);
      for (const stage of STAGES) {
        expect(heroMobCrop(deviceOfWidth(stage.w), stage.w, stage.h)).toBe(true);
        const [a, b] = await Promise.all([render(swap(full.src), full, stage), render(swap(crop.src), crop, stage)]);
        let sum = 0;
        for (let i = 0; i < a.length; i++) sum += Math.abs(a[i]! - b[i]!);
        // 平均差（0～255）：同一張圖分別壓縮約 1～3；裁錯位置、換錯檔會到十幾以上
        expect(sum / a.length, `${stage.w}×${stage.h}`).toBeLessThan(4);
      }
    },
    20000,
  );
});

// 引擎依寬度換算 pixelRatio，從檔案取 cellH × pixelRatio 高的範圍；比檔案高時 canvas 會少畫，底部露出一條細縫
describe('露餡：引擎取用的來源範圍不超出檔案', () => {
  const ROOT = resolve(__dirname, '../public');
  const sprites = [false, true].flatMap((mobCrop) =>
    heroScene('mob', 'zh', mobCrop)
      .elements.map((e) => e.sprite)
      .filter((s) => s.kind !== 'video'),
  );
  const unique = [...new Map(sprites.map((s) => [s.src, s])).values()];

  it.each(unique.map((s) => [s.src, s] as const))('%s', async (_src, s) => {
    for (const ext of ['jpg', 'webp']) {
      const { width = 0, height = 0 } = await sharp(resolve(ROOT, `.${s.src.replace(/\.jpg$/, `.${ext}`)}`)).metadata();
      const pr = width / (s.cellW * s.frames);
      expect(s.cellH * pr, ext).toBeLessThanOrEqual(height + 0.01);
    }
  });
});
