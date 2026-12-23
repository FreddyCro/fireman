// 動態圖表點陣的整數像素格子（chart-grid.ts）：#131「元素排列還是有不等距、有摩爾紋」
import { describe, expect, it } from 'vitest';
import { gridDot, gridPitch, snapPitch } from '../app/utils/chart-grid';

describe('gridPitch：點距取整數裝置像素', () => {
  it.each([
    [1.99, 2],
    [2.49, 2],
    [2.99, 3],
    [3.98, 4],
    [0.4, 1],
  ])('理想 %f → %i', (ideal, pitch) => {
    expect(gridPitch(ideal)).toBe(pitch);
  });

  it('四捨五入後超過放大上限就改無條件捨去（版面放不下時寧可小一點）', () => {
    expect(gridPitch(3.775, 1.04)).toBe(3);
    expect(gridPitch(3.02, 1.04)).toBe(3);
    expect(gridPitch(6.04, 1.04)).toBe(6);
    expect(gridPitch(1.6, 1.12)).toBe(1);
  });
});

describe('gridDot：點的邊長（裝置像素），一定留至少 1px 間距', () => {
  it.each([
    [2, 0.58, 1],
    [3, 0.58, 2],
    [4, 0.58, 2],
    [3, 0.68, 2],
    [5, 0.68, 3],
    [6, 0.68, 4],
    [1, 0.58, 1],
  ])('點距 %i、比例 %f → %i', (pitch, ratio, n) => {
    expect(gridDot(pitch, ratio)).toBe(n);
  });

  it('點距 ≥ 2 時點一定比點距小（相鄰點不黏在一起）', () => {
    for (let p = 2; p < 20; p++) for (const r of [0.3, 0.58, 0.68, 0.95]) expect(gridDot(p, r)).toBeLessThan(p);
  });
});

describe('snapPitch：CSS px 的點距換成裝置像素的整數倍（04 圓點）', () => {
  it.each([
    [7, 1.5, 2, 20 / 3],
    [7, 2, 2, 7],
    [3, 1.5, 1.2, 8 / 3],
    [2.4, 1, 1.2, 2],
    [1, 1, 2, 2],
  ])('%f px、dpr %f、下限 %f → %f', (v, dpr, min, out) => {
    const p = snapPitch(v, dpr, min);
    expect(p).toBeCloseTo(out, 9);
    expect(Math.abs(p * dpr - Math.round(p * dpr))).toBeLessThan(1e-9);
  });
});
