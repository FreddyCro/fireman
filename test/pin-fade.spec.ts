// 設計師回饋：段落、大標「置中原地淡入淡出」（ui/PinText、ui/BlurTitle 的 pin 模式共用 usePinFade）
import { describe, expect, it } from 'vitest';
import { pinFadeOpacity } from '../app/composables/usePinFade';

describe('pinFadeOpacity', () => {
  it('跑道頭尾透明（舞台滑進、滑出時看不到），中間完整顯示', () => {
    expect(pinFadeOpacity(0)).toBe(0);
    expect(pinFadeOpacity(1)).toBe(0);
    expect(pinFadeOpacity(0.2)).toBe(1);
    expect(pinFadeOpacity(0.5)).toBe(1);
    expect(pinFadeOpacity(0.8)).toBe(1);
  });

  it('淡入、淡出區間線性變化', () => {
    expect(pinFadeOpacity(0.1)).toBeCloseTo(0.5);
    expect(pinFadeOpacity(0.9)).toBeCloseTo(0.5);
    expect(pinFadeOpacity(0.15, { fadeInTo: 0.3, fadeOutAt: 0.7 })).toBeCloseTo(0.5);
  });

  it('進度超出 0～1 也夾在 0～1', () => {
    expect(pinFadeOpacity(-0.5)).toBe(0);
    expect(pinFadeOpacity(1.5)).toBe(0);
  });
});
