import { describe, expect, it } from 'vitest';
import { TRACK_VH as NO_TRAPPED_TRACK } from '../app/utils/02.no-trapped/fireChart';
import { TRACK_VH as VIOLATION_TRACK } from '../app/utils/03.violation/fireChart';
import { stagePos } from '../app/utils/04.manpower/chartDots';
import { lineRootMargin, PIN_TEXT_TRACK, PIN_TITLE_TRACK, pinFadeTrack, SCROLL_TIMING } from '../app/utils/scroll-timing';

describe('pinFadeTrack', () => {
  it('跑道 = 一個畫面 + fade + hold + fade，淡入淡出位置換成進度', () => {
    expect(pinFadeTrack({ fadeVh: 30, holdVh: 90, clearVh: 60 })).toEqual({
      trackVh: 250,
      fadeInTo: 0.2,
      fadeOutAt: 0.8,
      clearAt: 0.4,
    });
  });
});

describe('pin 段落淡入淡出統一', () => {
  it('PinText、大標、02 圖表進退場的淡入淡出都是 SCROLL_TIMING.pinFadeVh', () => {
    const fade = SCROLL_TIMING.pinFadeVh;
    for (const t of [PIN_TEXT_TRACK, PIN_TITLE_TRACK]) {
      const dist = t.trackVh - 100;
      expect(t.fadeInTo * dist).toBeCloseTo(fade);
      expect((1 - t.fadeOutAt) * dist).toBeCloseTo(fade);
    }
  });

  it('PinText：淡入淡出 24 → 28，跑道 220 → 228，停留、全清位置不變', () => {
    expect(PIN_TEXT_TRACK.trackVh).toBe(228);
    expect(PIN_TEXT_TRACK.clearAt * 128).toBeCloseTo(54);
  });
});

// 抽成設定時不改數值：以下是抽出前寫死的值，調整手感時再一併更新
describe('抽出設定前後數值不變', () => {

  it('BlurTitle pin：跑道 240、0.2 淡入、0.8 淡出、0.45 全清', () => {
    expect(PIN_TITLE_TRACK).toEqual({ trackVh: 240, fadeInTo: 0.2, fadeOutAt: 0.8, clearAt: 0.45 });
  });

  it('02、03 火災圖表跑道長度', () => {
    expect(NO_TRAPPED_TRACK).toBe(793);
    expect(VIOLATION_TRACK).toBe(737);
  });

  it('04 長條圖每段前 55% 移動', () => {
    expect(stagePos(0.25 + 0.25 * 0.55)).toBeCloseTo(1);
    expect(stagePos(0.25 + 0.25 * 0.275)).toBeCloseTo(0.5);
  });

  it('觸發線 0.5 → 視窗下半部不算', () => {
    expect(lineRootMargin(0.5)).toBe('0px 0px -50% 0px');
  });
});
