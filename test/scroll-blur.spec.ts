// 捲動模糊的量化與裝置上限（composables/useScrollBlur 用；效能修正：每幀重算 filter → 1px 一階）
import { describe, expect, it } from 'vitest';
import {
  BLUR_STEP,
  blurAt,
  blurFilter,
  maxBlurFor,
  MOB_MAX_BLUR,
  quantizeBlur,
  willChangeWith,
} from '../app/utils/scroll-blur';

describe('quantizeBlur', () => {
  it('四捨五入到 step 的倍數', () => {
    expect(quantizeBlur(9.6)).toBe(10);
    expect(quantizeBlur(9.4)).toBe(9);
    expect(quantizeBlur(0.49)).toBe(0);
    expect(quantizeBlur(2.3, 0.5)).toBe(2.5);
  });

  it('≤ 0、NaN 都是 0', () => {
    expect(quantizeBlur(0)).toBe(0);
    expect(quantizeBlur(-3)).toBe(0);
    expect(quantizeBlur(Number.NaN)).toBe(0);
  });
});

describe('blurAt', () => {
  it('進度 0 → clearAt 從 maxBlur 清到 0，之後維持 0', () => {
    expect(blurAt(0, 0.5, 10)).toBe(10);
    expect(blurAt(0.25, 0.5, 10)).toBe(5);
    expect(blurAt(0.5, 0.5, 10)).toBe(0);
    expect(blurAt(0.9, 0.5, 10)).toBe(0);
    expect(blurAt(-0.2, 0.5, 10)).toBe(10);
  });

  it('捲過整段只出現 maxBlur / step + 1 種值（filter 只重算約 10 次）', () => {
    const values = new Set<number>();
    for (let i = 0; i <= 1000; i++) values.add(blurAt(i / 1000, 0.6, 10));
    expect(values.size).toBe(10 / BLUR_STEP + 1);
  });
});

describe('maxBlurFor', () => {
  it('Mob 封頂 MOB_MAX_BLUR（4～6），pad、pc 照原值', () => {
    expect(MOB_MAX_BLUR).toBeGreaterThanOrEqual(4);
    expect(MOB_MAX_BLUR).toBeLessThanOrEqual(6);
    expect(maxBlurFor(10, 'mob')).toBe(MOB_MAX_BLUR);
    expect(maxBlurFor(3, 'mob')).toBe(3);
    expect(maxBlurFor(10, 'pad')).toBe(10);
    expect(maxBlurFor(10, 'pc')).toBe(10);
  });
});

describe('blurFilter / willChangeWith', () => {
  it('0 寫 none（不留一個 blur(0px) 的 filter）', () => {
    expect(blurFilter(0)).toBe('none');
    expect(blurFilter(3)).toBe('blur(3px)');
  });

  it('範圍內在 CSS 原本的 will-change 後面加 filter，範圍外回到 CSS 的值', () => {
    expect(willChangeWith('auto', true)).toBe('filter');
    expect(willChangeWith('opacity', true)).toBe('opacity, filter');
    expect(willChangeWith('opacity', false)).toBe('');
  });
});
