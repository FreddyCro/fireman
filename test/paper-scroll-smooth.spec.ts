// 捲動進度平滑（usePaperScene 的 tick，hero 與 02 超哥逃跑共用）：
// 1224 舊手機量測後 SMOOTH_TAU 80 → 40，手指停下後畫面追上的時間 0.31 → 0.14 秒
import { describe, expect, it } from 'vitest';
import { SMOOTH_SNAP, SMOOTH_TAU, smoothProgress } from '../app/utils/paper-scroll/smooth';

const FRAME = 1000 / 60;

/** 從 0 追 target 1，跑 ms 毫秒（60fps）後剩下的差距 */
function residualAfter(ms: number, tau = SMOOTH_TAU) {
  let p = 0;
  for (let t = 0; t < ms - 1e-6; t += FRAME) p = smoothProgress(p, 1, FRAME, tau);
  return 1 - p;
}

/** 等速捲動（每幀 target 前進 v），穩定後畫面落後幾毫秒 */
function steadyLagMs(tau = SMOOTH_TAU) {
  const v = 0.001;
  let target = 0;
  let p = 0;
  for (let i = 0; i < 300; i++) {
    target += v;
    p = smoothProgress(p, target, FRAME, tau);
  }
  return ((target - p) / v) * FRAME;
}

describe('smoothProgress', () => {
  it('SMOOTH_TAU 是 40ms（1224 舊手機量測，第 11 列）', () => {
    expect(SMOOTH_TAU).toBe(40);
  });

  it('手指停下後 0.15 秒內追到剩不到 3%；τ 80 時還差 15% 以上', () => {
    expect(residualAfter(150)).toBeLessThan(0.03);
    expect(residualAfter(150, 80)).toBeGreaterThan(0.15);
  });

  it('等速捲動約落後 33ms（τ 80 時約 73ms）', () => {
    expect(steadyLagMs()).toBeCloseTo(32.2, 0);
    expect(steadyLagMs(80)).toBeCloseTo(71.9, 0);
  });

  it('跟幀率無關：一個 32ms 的 tick 等於兩個 16ms 的 tick', () => {
    const once = smoothProgress(0, 1, 32);
    const twice = smoothProgress(smoothProgress(0, 1, 16), 1, 16);
    expect(once).toBeCloseTo(twice, 10);
  });

  it('差距小於 SMOOTH_SNAP 直接對齊 target，不會超過也不會倒退', () => {
    expect(smoothProgress(0.5, 0.5 + SMOOTH_SNAP / 2, FRAME)).toBe(0.5 + SMOOTH_SNAP / 2);
    const up = smoothProgress(0.2, 0.8, 1000);
    expect(up).toBeGreaterThan(0.2);
    expect(up).toBeLessThanOrEqual(0.8);
    const down = smoothProgress(0.8, 0.2, FRAME);
    expect(down).toBeLessThan(0.8);
    expect(down).toBeGreaterThan(0.2);
  });
});
