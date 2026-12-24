// 設計師回饋（12/24）：iPhone SE 一代（320×568，Safari 可視高約 445，工具列收起約 526）四處版面超出或疊字。
// 行數是瀏覽器實測（320 寬、左右留白 26）。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ESCAPE_CUES, escapeCaptionBelow, escapeMobOverlayY } from '../app/utils/02.no-trapped/escape';
import { buildLayout } from '../app/utils/04.manpower/chartDots';

const read = (p: string) => readFileSync(resolve(__dirname, '../app/components', p), 'utf8').replaceAll('\r\n', '\n');
const noTrapped = read('02.no-trapped/NoTrapped.scss');
const escape = read('02.no-trapped/NoTrappedEscape.scss');
const chart = read('04.manpower/ManpowerChart.scss');
const chartVue = read('04.manpower/ManpowerChart.vue');
const ending = read('05.ending/Ending.scss');

/** 取 2 格縮排的 &__name 區塊 */
const block = (scss: string, name: string) => scss.match(new RegExp(`\\n {2}&${name} \\{[\\s\\S]*?\\n {2}\\}`))?.[0] ?? '';
/** 區塊裡 clamp(min, stable-svh(n), max) 在可視高 svh 時的值 */
const lineHeight = (scss: string, name: string, svh: number) => {
  const m = block(scss, name).match(/line-height: clamp\((\d+)px, stable-svh\(([\d.]+)\), (\d+)px\)/);
  expect(m).not.toBeNull();
  return Math.min(Number(m![3]), Math.max(Number(m![1]), (Number(m![2]) * svh) / 100));
};

describe('iPhone SE 一代（320 寬）', () => {
  for (const svh of [445, 526]) {
    it(`英文導言（大標 4 行＋內文 9 行）放得進 ${svh} 高`, () => {
      const h = 4 * lineHeight(noTrapped, '__intro-title', svh) + 20 + 9 * lineHeight(noTrapped, '__intro-lead', svh);
      expect(h).toBeLessThanOrEqual(svh - 20);
    });

    it(`英文圖表後引言（17 行）放得進 ${svh} 高`, () => {
      expect(17 * lineHeight(noTrapped, '__text--pin', svh)).toBeLessThanOrEqual(svh - 20);
    });
  }

  it('只縮英文、只縮 360 以下；不用 @container（iOS 15 不支援）', () => {
    for (const name of ['__intro-title', '__intro-lead', '__text--pin']) {
      expect(block(noTrapped, name)).toMatch(/&:lang\(en\) \{\s*@include rwd-max\(\$small-phone\) \{\s*line-height: clamp/);
    }
    for (const scss of [noTrapped, chart, ending]) expect(scss.replace(/\/\/.*$/gm, '')).not.toContain('@container');
  });

  it('消防比問句：mob 由內容撐高第一列，把「一位民眾」往下推，不疊字', () => {
    expect(block(chart, '__intro')).toMatch(/grid-template-rows: minmax\(max-content, calc\(50% - 12px\)\) auto/);
    expect(block(chart, '__intro-head')).not.toContain('position: absolute');
  });

  // 圖框 0.9 × 445 ≈ 401；英文標題兩行底 90、中文一行底 60；標籤高約 48、56
  it.each([
    ['英文', 90, 48],
    ['中文', 60, 56],
  ])('消防比長條（%s）：台灣長條頂端不碰到數字', (_l, titleBottom, labelH) => {
    const L = buildLayout({ w: 268, h: 401, wide: false, titleBottom, introX: 134, introY: 310, dpr: 2 });
    const s3 = L.stages[3]!;
    let top = Infinity;
    for (let i = 0; i < L.n; i++) if (s3.a[i]! > 0) top = Math.min(top, s3.y[i]! - s3.r[i]!);
    expect(top - (L.labelTop + labelH)).toBeGreaterThanOrEqual(8);
  });

  it('一般手機的標題到國名仍是 36', () => {
    for (const h of [498, 560]) {
      expect(buildLayout({ w: 323, h, wide: false, titleBottom: 90, introX: 160, introY: 310, dpr: 2 }).labelTop).toBe(126);
    }
  });

  it('長條標籤：Singapore（4.8em）、1,280（2.6em）不超過每條的寬度；414 寬照稿 14、24', () => {
    const m = chartVue.match(/BAR_CAP = \{ name: \{ zh: [\d.]+, en: ([\d.]+) \}, value: ([\d.]+) \}/)!;
    expect(Number(m[1]) * 4.8).toBeLessThanOrEqual(1);
    expect(Number(m[2]) * 2.6).toBeLessThanOrEqual(1);
    expect((362 / 5) * Number(m[1])).toBeGreaterThanOrEqual(14);
    expect((362 / 5) * Number(m[2])).toBeGreaterThanOrEqual(24);
  });

  it('英文導購：火焰縮 0.8、文字收緊', () => {
    expect(block(ending, '__fire')).toMatch(/rwd-max\(\$small-phone\) \{\s*width: 208px;\s*margin: -152px 0 -15px/);
    expect(block(ending, '__title')).toMatch(/rwd-max\(\$small-phone\) \{\s*font-size: 22px;\s*line-height: 28px/);
    expect(ending).toMatch(/rwd-max\(\$small-phone\) \{\s*margin: 8px 0;\s*line-height: 21px/);
  });

  // 超哥故事：字頂靠人物腳底、往下排的兩句，最後一行曾被畫面底裁掉
  it('探勘、走路的字：縮小、並往上收到可視高以內', () => {
    expect(ESCAPE_CUES.filter((c) => escapeCaptionBelow('mob', c))).toEqual(['acid', 'corridor']);
    for (const d of ['pad', 'pc'] as const) expect(ESCAPE_CUES.some((c) => escapeCaptionBelow(d, c))).toBe(false);
    const rules = [...escape.matchAll(/__caption--below(?::lang\(en\))? \{\n\s*@media screen and \(max-width: 360px\) and \(max-height: 600px\) \{([^}]*)\}/g)].map((m) => m[1]!);
    expect(rules).toHaveLength(2);
    expect(rules[0]).toContain('transform: translateY(min(0px, calc(stable-svh(100) - 12px - 100% - var(--caption-top))))');
    expect(rules[1]).toMatch(/font-size: 15px;\s*line-height: 21px/);
    // 走路：工具列收起（526）時英文 4 行 × 21 在腳下放得下，不用往上收到腳上
    expect(escapeMobOverlayY(544, 320, 526) + 4 * 21).toBeLessThanOrEqual(526 - 12);
  });
});
