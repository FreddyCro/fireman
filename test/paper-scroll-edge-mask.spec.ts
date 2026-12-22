// 邊緣遮罩：仿 Figma 樓梯圖（2486:540）畫在圖裡的暗角
import { describe, expect, it } from 'vitest';
import { STAIR_EDGE, designFadeAlpha, designFadeStops, edgeAlpha, edgeMaskAlpha, edgeRamp } from '../app/utils/paper-scroll/edge-mask';

describe('edgeRamp', () => {
  it('0 → 1、單調遞增、區間外夾住', () => {
    expect(edgeRamp(0)).toBe(0);
    expect(edgeRamp(1)).toBe(1);
    expect(edgeRamp(-1)).toBe(0);
    expect(edgeRamp(2)).toBe(1);
    for (let t = 0; t < 1; t += 0.05) expect(edgeRamp(t + 0.05)).toBeGreaterThanOrEqual(edgeRamp(t));
  });

  it('前段平、後段陡（樓梯圖淡出帶中點只有約三成亮）', () => {
    expect(edgeRamp(0.5)).toBeGreaterThan(0.3);
    expect(edgeRamp(0.5)).toBeLessThan(0.45);
  });
});

describe('edgeAlpha（樓梯比例）', () => {
  it('邊上全透明、淡出帶以內全不透明', () => {
    expect(edgeAlpha(0, 0.5, STAIR_EDGE)).toBe(0);
    expect(edgeAlpha(1, 0.5, STAIR_EDGE)).toBe(0);
    expect(edgeAlpha(0.5, 0, STAIR_EDGE)).toBe(0);
    expect(edgeAlpha(0.5, 1, STAIR_EDGE)).toBe(0);
    expect(edgeAlpha(0.5, 0.5, STAIR_EDGE)).toBe(1);
    expect(edgeAlpha(0.16, 0.12, STAIR_EDGE)).toBe(1);
    expect(edgeAlpha(0.84, 0.92, STAIR_EDGE)).toBe(1);
  });

  it('inset：內容框外透明，淡出帶從內容的邊開始', () => {
    const m = { bottom: 0.1, inset: { bottom: 0.2 } };
    expect(edgeAlpha(0.5, 0.85, m)).toBe(0); // 黑帶內
    expect(edgeAlpha(0.5, 0.8, m)).toBe(0); // 內容的邊
    expect(edgeAlpha(0.5, 0.7, m)).toBe(1); // 淡出帶（內容框高的 10% ＝ 整張 8%）以內
    expect(edgeAlpha(0.5, 0.76, m)).toBeGreaterThan(0);
    expect(edgeAlpha(0.5, 0.76, m)).toBeLessThan(1);
  });

  it('沒設的邊不淡出', () => {
    expect(edgeAlpha(0, 0.5, { right: 0.2 })).toBe(1);
  });
});

describe('edgeMaskAlpha', () => {
  const w = 200;
  const h = 100;

  it('無顆粒時左右對稱、中央 255、角落 0', () => {
    const a = edgeMaskAlpha(w, h, { ...STAIR_EDGE, grain: 0 });
    expect(a[50 * w + 100]).toBe(255);
    expect(a[0]).toBe(0);
    for (const x of [0, 5, 10, 20, 30]) expect(a[50 * w + x]).toBe(a[50 * w + (w - 1 - x)]);
  });

  it('顆粒只出現在淡出帶，且同尺寸結果固定', () => {
    const plain = edgeMaskAlpha(w, h, { ...STAIR_EDGE, grain: 0 });
    const grainy = edgeMaskAlpha(w, h, STAIR_EDGE);
    expect(edgeMaskAlpha(w, h, STAIR_EDGE)).toEqual(grainy);
    // 中央不受影響
    expect(grainy[50 * w + 100]).toBe(255);
    // 淡出帶裡有擾動
    let diff = 0;
    for (let x = 5; x < 30; x++) diff += Math.abs(grainy[50 * w + x]! - plain[50 * w + x]!);
    expect(diff).toBeGreaterThan(0);
  });
});

// 設計畫布上下緣淡入底色（超哥樓梯：長圖被設計畫布裁出的硬邊）
describe('designFadeStops', () => {
  it('畫布邊全是底色、帶的內側完全透明，中間單調遞減', () => {
    const stops = designFadeStops();
    expect(stops[0]).toEqual([0, 1]);
    expect(stops.at(-1)).toEqual([1, 0]);
    for (let i = 1; i < stops.length; i++) {
      expect(stops[i]![0]).toBeGreaterThan(stops[i - 1]![0]);
      expect(stops[i]![1]).toBeLessThanOrEqual(stops[i - 1]![1]);
    }
  });
});

// 顆粒版 designFade（1222 設計師回饋：水簾洞上下遮罩改成像 mp-illustration 的顆粒淡出）
describe('designFadeAlpha', () => {
  const w = 40;
  const h = 60;
  const col = (a: Uint8ClampedArray, x: number) => Array.from({ length: h }, (_, y) => a[y * w + x]!);

  it('top 帶：第 0 列（畫布邊）幾乎全是底色，最後一列完全露出圖，沒有顆粒時單調遞減', () => {
    const a = col(designFadeAlpha(w, h, 'top'), 7);
    expect(a[0]).toBeGreaterThanOrEqual(254);
    expect(a.at(-1)).toBeLessThanOrEqual(1);
    for (let y = 1; y < h; y++) expect(a[y]!).toBeLessThanOrEqual(a[y - 1]!);
  });

  it('bottom 帶是 top 帶上下翻過來', () => {
    const top = designFadeAlpha(w, h, 'top');
    const bottom = designFadeAlpha(w, h, 'bottom');
    for (let y = 0; y < h; y++) expect(bottom[(h - 1 - y) * w + 3]).toBe(top[y * w + 3]);
  });

  it('沒有顆粒時等於 1 − edgeRamp（跟平滑漸層 designFadeStops 同一條曲線）', () => {
    const a = col(designFadeAlpha(w, h, 'top'), 0);
    for (let y = 0; y < h; y++) expect(a[y]! / 255).toBeCloseTo(1 - edgeRamp((y + 0.5) / h), 2);
  });

  it('有顆粒：同尺寸每次一樣；擾動只在帶中段，強度同 STAIR_EDGE', () => {
    const g = STAIR_EDGE.grain!;
    const plain = designFadeAlpha(w, h, 'top');
    const grainy = designFadeAlpha(w, h, 'top', g);
    expect(designFadeAlpha(w, h, 'top', g)).toEqual(grainy);
    let diff = 0;
    for (let i = 0; i < plain.length; i++) {
      const d = Math.abs(grainy[i]! - plain[i]!);
      const a = plain[i]! / 255;
      // 擾動上限 g·4a(1−a)（再加四捨五入）
      expect(d).toBeLessThanOrEqual(Math.ceil(g * 4 * a * (1 - a) * 255) + 1);
      diff += d;
    }
    expect(diff).toBeGreaterThan(0);
    // 畫布邊那列不被顆粒打出亮點
    for (let x = 0; x < w; x++) expect(grainy[x]!).toBeGreaterThanOrEqual(250);
  });
});
