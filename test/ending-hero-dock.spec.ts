import { describe, expect, it } from 'vitest';
import { COLLAGE_PC_MAX_W, HERO, HERO_DOCK, heroDockStartLine, LAYOUTS } from '../app/utils/05.ending/collage';

// 設計師回饋 143「PC 超過 16:9 要滿版」：大圖起點滿寬（空位 100% 視窗寬），縮回封頂、置中的拼貼框。
// 縮小是線性的，右緣從 vw 走到格子右緣；格子右緣 < vw 就會在右邊露黑。
describe('ending pc collage cap', () => {
  const { frame, stack } = LAYOUTS.pc;
  const hero = stack.find((r) => r.id === HERO.id)!;
  /** 縮完時大圖右緣與視窗右緣的距離（px） */
  const rightGap = (vw: number) => {
    const frameW = Math.min(vw, frame.maxW ?? Infinity);
    const frameLeft = (vw - frameW) / 2;
    const heroRight = frameLeft + ((hero.x - frame.x + hero.w) / frame.w) * frameW;
    return vw - heroRight;
  };

  it('PC 拼貼框封頂 2560', () => {
    expect(COLLAGE_PC_MAX_W).toBe(2560);
    expect(frame.maxW).toBe(COLLAGE_PC_MAX_W);
  });

  it.each([1280, 1440, 1920, 2537, 2545, 2560])('vw %i：縮完右緣貼齊視窗（不露黑）', (vw) => {
    expect(rightGap(vw)).toBeCloseTo(0, 6);
  });

  it('超過封頂才露黑：寬 3000 右邊 220', () => {
    expect(rightGap(3000)).toBeCloseTo((3000 - 2560) / 2, 6);
  });
});

// 結尾大圖縮小定位（設計師回饋 143：PAD 第一張綁捲動縮小太快，要比照 PC）
// ScrollTrigger：start = `top <startLine>px`（空位上緣碰到這條線開始縮），end = `bottom 25%`（三載具相同）
const spacerH = (vw: number, bp: 'mob' | 'pad' | 'pc') => (bp === 'mob' ? (vw * 500) / 414 : (vw * HERO.h) / HERO.w);
/** 縮小的捲動距離（vh） */
const distVh = (bp: 'mob' | 'pad' | 'pc', vw: number, vh: number) => {
  const h = spacerH(vw, bp);
  const start = heroDockStartLine(bp, vh, h); // 空位上緣在 start 線時開始
  const endTop = vh * HERO_DOCK.endLine - h; // 空位下緣在 25% 時，上緣的位置
  return ((start - endTop) / vh) * 100;
};

describe('ending hero dock range', () => {
  it('pad 的距離＝PC 16:9 畫面的距離（空位高 519/1280 × 16/9 − 25）', () => {
    const pc169 = (HERO.h / HERO.w) * (16 / 9) * 100 - HERO_DOCK.endLine * 100;
    expect(HERO_DOCK.padVh).toBeCloseTo(pc169, 0);
  });

  it('pc、mob 維持 top top（start 線 0）', () => {
    expect(heroDockStartLine('pc', 1080, spacerH(1920, 'pc'))).toBe(0);
    expect(heroDockStartLine('pc', 1400, spacerH(2560, 'pc'))).toBe(0);
    expect(heroDockStartLine('mob', 896, spacerH(414, 'mob'))).toBe(0);
  });

  it.each([
    [1024, 1366],
    [768, 1024],
    [1180, 820],
  ])('pad %ix%i 的縮小距離為 padVh', (vw, vh) => {
    expect(distVh('pad', vw, vh)).toBeCloseTo(HERO_DOCK.padVh, 5);
  });

  it('pad 開始時大圖整張在畫面內', () => {
    for (const [vw, vh] of [
      [1024, 1366],
      [768, 1024],
      [1180, 820],
    ] as const) {
      const start = heroDockStartLine('pad', vh, spacerH(vw, 'pad'));
      expect(start).toBeGreaterThanOrEqual(0);
      expect(start + spacerH(vw, 'pad')).toBeLessThanOrEqual(vh);
    }
  });

  it('pad 空位比 padVh 還高時不縮短（不比原本的 top top 快）', () => {
    expect(heroDockStartLine('pad', 400, 1000)).toBe(0);
  });
});
