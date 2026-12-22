// 開場 Loading（設計師回饋 1222 第 123 列）：百分比 ＝ hero 首段素材（不含延後載入的 3-6v）載完幾個，
// 畫面上的數字平滑追上去，不跳號、不倒退、不會在真的載完前顯示 100
import { describe, expect, it } from 'vitest';
import { LOADING_MIN_RATE, loadingPercent, stepDisplay } from '../app/utils/loading';

describe('loadingPercent', () => {
  it('還不知道總數時是 0', () => {
    expect(loadingPercent(0, 0)).toBe(0);
  });

  it('依載完的比例取整數，無條件捨去', () => {
    expect(loadingPercent(1, 3)).toBe(33);
    expect(loadingPercent(2, 3)).toBe(66);
  });

  it('全部載完才是 100，差一個都不是', () => {
    expect(loadingPercent(199, 200)).toBe(99);
    expect(loadingPercent(3, 3)).toBe(100);
  });

  it('超出範圍時夾在 0～100', () => {
    expect(loadingPercent(5, 3)).toBe(100);
    expect(loadingPercent(-1, 3)).toBe(0);
  });
});

describe('stepDisplay', () => {
  it('不會超過目標、不會倒退', () => {
    expect(stepDisplay(40, 50, 10_000)).toBe(50);
    expect(stepDisplay(60, 50, 16)).toBe(60);
  });

  it('每幀至少前進最低速度，差距大時追得更快', () => {
    const slow = stepDisplay(0, 1, 16) - 0;
    expect(slow).toBeCloseTo(Math.min(1, LOADING_MIN_RATE * 16), 6);
    const far = stepDisplay(0, 100, 16);
    expect(far).toBeGreaterThan(LOADING_MIN_RATE * 16);
  });

  it('素材一次全到時，0 → 100 在 1 秒內跑完（60fps）', () => {
    let v = 0;
    let ms = 0;
    while (v < 100 && ms < 5000) {
      v = stepDisplay(v, 100, 16);
      ms += 16;
    }
    expect(v).toBe(100);
    expect(ms).toBeLessThanOrEqual(1000);
  });
});
