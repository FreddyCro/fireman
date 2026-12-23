// 04 屏東地圖：分鏡資料與小圓點移動（stations.ts、flow.ts）
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { arcPoint, dotOpacity, dotProgress } from '../app/utils/04.manpower/flow';
import {
  FLOW_DOTS,
  PINGTUNG_BEATS,
  PINGTUNG_CAMERA,
  PINGTUNG_REVEAL,
  STATION_BASE,
} from '../app/utils/04.manpower/stations';

describe('PINGTUNG_BEATS', () => {
  it('換文字的那一格維持上一格的人數與圓點（先換文字，再捲才動）', () => {
    for (let i = 1; i < PINGTUNG_BEATS.length; i++) {
      const prev = PINGTUNG_BEATS[i - 1]!;
      const cur = PINGTUNG_BEATS[i]!;
      if (cur.text === prev.text || !prev.counts) continue;
      expect(cur.counts).toEqual(prev.counts);
      expect(cur.flow).toBe(prev.flow);
    }
  });

  it('移過去的人數與小圓點數一致（每條路線 FLOW_DOTS 人）', () => {
    const moved = PINGTUNG_BEATS.find((b) => b.flow === 'jianguo')!;
    expect(STATION_BASE.pingtung - moved.counts!.pingtung).toBe(FLOW_DOTS);
    expect(STATION_BASE.gongguan - moved.counts!.gongguan).toBe(FLOW_DOTS);
  });
});

describe('flow', () => {
  it('弧線兩端是起點、終點', () => {
    expect(arcPoint([0, 0], [10, 0], 0.3, 0)).toEqual([0, 0]);
    expect(arcPoint([0, 0], [10, 0], 0.3, 1)).toEqual([10, 0]);
    expect(arcPoint([0, 0], [10, 0], 0.3, 0.5)[1]).not.toBe(0);
  });

  it('p＝0、1 時所有圓點在端點且隱藏', () => {
    for (let i = 0; i < FLOW_DOTS; i++) {
      expect(dotProgress(0, i, FLOW_DOTS)).toBe(0);
      expect(dotProgress(1, i, FLOW_DOTS)).toBe(1);
      expect(dotOpacity(dotProgress(0, i, FLOW_DOTS))).toBe(0);
      expect(dotOpacity(dotProgress(1, i, FLOW_DOTS))).toBe(0);
    }
  });

  it('移動中前面的圓點領先', () => {
    expect(dotProgress(0.5, 0, FLOW_DOTS)).toBeGreaterThan(dotProgress(0.5, FLOW_DOTS - 1, FLOW_DOTS));
  });
});

// 設計回饋 #53：屏東放大完成後，等白點出現完全，再出現分隊名稱和數字；中文文塊左右對齊
describe('PINGTUNG_REVEAL', () => {
  const SCSS = readFileSync(resolve(__dirname, '../app/components/04.manpower/ManpowerPingtung.scss'), 'utf8');
  /** `selector {` 開始到第一個獨占一行的 `}`（跳過 `#{$var}` 內插）的內容 */
  const block = (sel: string) => {
    const i = SCSS.indexOf(`${sel} {`);
    if (i < 0) throw new Error(`${sel} not found`);
    const end = SCSS.slice(i).search(/\n\s*\}/);
    return SCSS.slice(i, i + end);
  };

  it('分隊標籤在白點完全淡入後才開始', () => {
    expect(PINGTUNG_REVEAL.labelDelay).toBeGreaterThanOrEqual(PINGTUNG_REVEAL.dotDelay + PINGTUNG_REVEAL.fade);
  });

  it('分隊標籤在 zoom 結束後才開始', () => {
    expect(PINGTUNG_REVEAL.labelDelay).toBeGreaterThanOrEqual(PINGTUNG_CAMERA.duration);
  });

  it('SCSS 的延遲吃元件帶入的變數，且只寫在 zoomed 狀態（往回捲不延遲）', () => {
    expect(block('&__map--zoomed &__dot')).toContain('transition-delay: var(--dot-delay');
    expect(block('&__map--zoomed &__station')).toContain('transition-delay: var(--label-delay');
    // 兩個空白縮排＝基底規則（不是 --zoomed 那條）
    expect(block('  &__dot')).not.toContain('transition-delay');
    expect(block('  &__station')).not.toContain('transition-delay');
  });

  it('中文內文左右對齊、英文不對齊', () => {
    expect(block('&:lang(zh)')).toContain('text-align: justify');
    expect(SCSS).not.toMatch(/:lang\(en\)\s*\{[^}]*text-align:\s*justify/);
  });
});
