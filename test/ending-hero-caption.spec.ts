import { describe, expect, it } from 'vitest';
import { HERO, HERO_CAPTION_GAP, heroCaptionCover, heroCaptionX, LAYOUTS } from '../app/utils/05.ending/collage';

// 設計師回饋（12/24）「第一張大火圖縮小時，左下方文字圖說要跟著移動」
const heroOf = (bp: 'mob' | 'pad' | 'pc') => LAYOUTS[bp].stack.find((r) => r.id === HERO.id)!;

describe('大圖圖說跟著縮小移動', () => {
  it.each(['pad', 'pc'] as const)('%s：縮完時壓在大圖左下角的是 search，圖說停在它右邊、大圖範圍內', (bp) => {
    const hero = heroOf(bp);
    const cover = heroCaptionCover(LAYOUTS[bp])!;
    expect(cover.id).toBe('search');
    const at = (p: number) => heroCaptionX(p, hero.x, { left: cover.x, right: cover.x + cover.w });
    expect(at(0)).toBe(0);
    expect(at(0.5)).toBeCloseTo(hero.x * 0.5);
    expect(at(1)).toBeCloseTo(cover.x + cover.w + HERO_CAPTION_GAP);
    // 圖說約 150px 寬
    expect(at(1) + 150).toBeLessThan(hero.x + hero.w);
    // 一路往右、不跳
    for (let i = 1; i <= 100; i++) {
      const step = at(i / 100) - at((i - 1) / 100);
      expect(step).toBeGreaterThan(0);
      expect(step).toBeLessThan(hero.x * 0.02);
    }
  });

  it.each(['pad', 'pc'] as const)('%s：大圖縮小前後下緣同高，圖說只需要水平移動', (bp) => {
    const { frame } = LAYOUTS[bp];
    const hero = heroOf(bp);
    expect(hero.y + hero.h - frame.y).toBeCloseTo(frame.overlap);
  });

  it('mob：大圖不縮，圖說不動', () => {
    expect(heroCaptionCover(LAYOUTS.mob)).toBeUndefined();
    expect(heroCaptionX(0.5, heroOf('mob').x)).toBe(0);
  });
});
