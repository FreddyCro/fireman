// 設計師回饋 #141「屏東案件地圖：英文版文字，手機版優先縮矮行高，下方圖表才不會被擠太小」。
// mob 舞台（100svh）是 size container，英文內文依舞台高度分段縮行高（字級 18 不變），zh、Pad、PC 不動。
// 檢查 ManpowerPingtung.scss 的規則，並用實測的英文最長段行數驗算常見手機尺寸整組（文字＋20＋地圖）放得進舞台。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SCSS = readFileSync(resolve(__dirname, '../app/components/04.manpower/ManpowerPingtung.scss'), 'utf8');

/** `@include rwd-max('tablet') {` 的區塊內容（用大括號計數找結尾） */
function mobBlock(src: string): string {
  const start = src.indexOf("@include rwd-max('tablet')");
  if (start < 0) throw new Error("rwd-max('tablet') not found");
  const open = src.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(open + 1, i);
  }
  throw new Error("rwd-max('tablet') not closed");
}

/** `@container (max-height: Hpx) { line-height: Lpx; }` 依原始順序 */
function lineHeightSteps(src: string): { maxH: number; lh: number }[] {
  const re = /@container\s*\(max-height:\s*(\d+)px\)\s*\{\s*line-height:\s*(\d+)px;/g;
  return [...src.matchAll(re)].map((m) => ({ maxH: Number(m[1]), lh: Number(m[2]) }));
}

/** 舞台高 h 時實際生效的行高：條件成立的規則裡最後一條勝出（沒有就是 mp-body 的 36） */
function lineHeightAt(steps: { maxH: number; lh: number }[], h: number): number {
  return steps.reduce((lh, s) => (h <= s.maxH ? s.lh : lh), 36);
}

/** 地圖高：寬 min(317, 內容寬, (100svh − 300) × 317/353)，比例 317:353 */
function mapHeight(w: number, h: number): number {
  const innerW = Math.min(362, w - 52);
  return Math.min(317, innerW, ((h - 300) * 317) / 353) * (353 / 317);
}

describe('lineHeightAt', () => {
  const steps = [
    { maxH: 700, lh: 30 },
    { maxH: 600, lh: 24 },
  ];
  it.each([
    [800, 36],
    [700, 30],
    [650, 30],
    [600, 24],
    [500, 24],
  ])('h=%i → %i', (h, lh) => {
    expect(lineHeightAt(steps, h)).toBe(lh);
  });
});

describe('#141 屏東地圖 mob 英文縮行高', () => {
  const mob = mobBlock(SCSS);
  const steps = lineHeightSteps(mob);

  it("只在 mob（rwd-max('tablet')）把舞台設成 size container", () => {
    expect(mob).toMatch(/&__stage\s*\{\s*container-type:\s*size;/);
    expect(SCSS.replace(mob, '')).not.toMatch(/container-type:\s*size/);
  });

  it('只套英文（:lang(en)），規則由高到低排（矮的覆蓋高的）', () => {
    expect(mob).toMatch(/&__text:lang\(en\)\s*\{\s*@container/);
    expect(steps.length).toBeGreaterThan(0);
    for (let i = 1; i < steps.length; i++) {
      expect(steps[i]!.maxH).toBeLessThan(steps[i - 1]!.maxH);
      expect(steps[i]!.lh).toBeLessThan(steps[i - 1]!.lh);
    }
  });

  it('行高不低於 24（字級 18 的 1.33 倍）', () => {
    for (const s of steps) expect(s.lh).toBeGreaterThanOrEqual(24);
  });

  // 英文三段裡最長那段的行數（2026-12-23 在 localhost 以 iframe 實測，Noto Sans 18px，無捲軸）
  // 文案或字型改了要重量
  const viewports = [
    { w: 320, h: 568, lines: 11, keep: false },
    { w: 360, h: 640, lines: 10, keep: false },
    { w: 375, h: 667, lines: 9, keep: false },
    { w: 375, h: 812, lines: 9, keep: true },
    { w: 390, h: 844, lines: 9, keep: true },
    { w: 414, h: 896, lines: 9, keep: true },
  ];

  it.each(viewports)('$w×$h：整組放得進舞台，上下至少留 8', ({ w, h, lines, keep }) => {
    const lh = lineHeightAt(steps, h);
    if (keep) expect(lh).toBe(36); // 夠高的手機維持稿上 18/36
    const total = lines * lh + 20 + mapHeight(w, h);
    expect((h - total) / 2).toBeGreaterThanOrEqual(8);
  });
});
