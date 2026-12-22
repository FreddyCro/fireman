// 設計師回饋 #130：開頭標題動畫等比放大，1280px 為一倍、線性放大到 1920 封頂（1.5 倍），1280 以下不變。
// 標題影片在 canvas 裡畫，縮放由引擎的 stageCoverScale + containWidth 決定；章節標題（BlurTitle）是 CSS，見 mixins.scss 的 $pc-scale
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { compileString } from 'sass';
import { describe, expect, it } from 'vitest';
import { heroScene, type HeroLocale } from '../app/utils/01.hero/scene';
import { PC_BREAKPOINTS, ULTRA_BREAKPOINTS } from '../app/utils/constants';
import type { Device } from '../app/utils/get-device';
import { stageCoverScale } from '../app/utils/paper-scroll/scene';
import { fitTransform, visibleDesignRect } from '../app/utils/paper-scroll/viewport';
import type { ElementConfig } from '../app/utils/paper-scroll/types';

const title = (d: Device, l: HeroLocale) => heroScene(d, l).elements.find((e) => e.id === 'title')!;
const drawn = (el: ElementConfig, stage: { w: number; h: number }) => {
  const s = stageCoverScale(el.sprite, stage, el.cover, el.containWidth);
  return { w: el.sprite.cellW * s, h: el.sprite.cellH * s };
};
/** 1280 為一倍：畫出來的影片寬 / 1280 */
const ratio = (el: ElementConfig, stage: { w: number; h: number }) => drawn(el, stage).w / PC_BREAKPOINTS;

describe('hero 標題影片 PC 等比放大（#130）', () => {
  it.each(['zh', 'en'] as const)('%s：1280 一倍、1920 一倍半，中間線性、只看寬度', (l) => {
    const el = title('pc', l);
    // 一般桌機瀏覽器扣掉工具列後比 16:9 扁，也照寬度放大（原本整支放進舞台，會被高度限住）
    for (const [w, h] of [
      [1280, 650],
      [1280, 720],
      [1440, 760],
      [1600, 800],
      [1920, 940],
      [1920, 1080],
    ] as const) {
      expect(ratio(el, { w, h })).toBeCloseTo(w / PC_BREAKPOINTS);
    }
  });

  it.each(['zh', 'en'] as const)('%s：1920 以上封頂（2560 也是 1.5 倍、置中、四周黑底）', (l) => {
    const el = title('pc', l);
    expect(drawn(el, { w: 2560, h: 1270 }).w).toBeCloseTo(ULTRA_BREAKPOINTS);
    expect(drawn(el, { w: 2560, h: 1440 }).w).toBeCloseTo(ULTRA_BREAKPOINTS);
    expect(ratio(el, { w: 2560, h: 1440 })).toBeCloseTo(1.5);
  });

  it('舞台很扁時，字的範圍（格子中間 keepH）仍完整留在舞台內', () => {
    const el = title('pc', 'zh');
    const stage = { w: 1920, h: 500 };
    expect(drawn(el, stage).h * el.containWidth!.keepH).toBeLessThanOrEqual(stage.h + 0.001);
  });

  it.each(['pad', 'mob'] as const)('%s 不變（1280 以下沒有等比放大）', (d) => {
    expect(title(d, 'zh').containWidth).toBeUndefined();
    expect(title(d, 'en').containWidth).toBeUndefined();
  });
});

describe('章節標題 PC 等比放大（#130，CSS $pc-scale）', () => {
  const styles = resolve(__dirname, '../app/assets/styles');

  it('$pc-scale = 100vw / 1280，夾在 1～1.5（斷點取自 mixins.scss）', () => {
    const css = compileString('@use "mixins" as *;\n.x { scale: $pc-scale; }', { loadPaths: [styles] }).css;
    expect(css).toContain(
      `scale: clamp(1, tan(atan2(100vw, ${PC_BREAKPOINTS}px)), ${ULTRA_BREAKPOINTS / PC_BREAKPOINTS});`,
    );
  });

  it('BlurTitle 只在 pc 斷點以上套用', () => {
    const scss = readFileSync(resolve(__dirname, '../app/components/ui/BlurTitle.scss'), 'utf8');
    const block = scss.match(/@include rwd-min\('pc'\) \{[^}]*scale: \$pc-scale;[^}]*\}/);
    expect(block).not.toBeNull();
    expect(scss.match(/scale: \$pc-scale/g)).toHaveLength(1);
  });
});

// 設計師回饋 #127：「標題動畫 MOB是PAD版影片檔，頂高左右向內裁切」——是規格不是 bug（同一 section 的註記第 2 點）：
// Mob 沿用 Pad 版影片（1024×1364），高度頂滿舞台、水平置中，左右多出來的裁掉。
// 稿上 MOB_ch／MOB_en（414×736）字佔格高約 54%／32%，等於 Pad 影片高度頂滿（影片裡字佔 52.5%／29.5%）
describe('hero 標題影片 Mob 頂高、左右裁切（#127）', () => {
  /** 影片第一格（完整的字）亮部範圍，佔影片寬高的比例（瀏覽器量 title_pad／title_en_pad，往外取整） */
  const TEXT = {
    zh: { x: [0.44, 0.56], y: [0.23, 0.77] },
    en: { x: [0.3, 0.7], y: [0.32, 0.63] },
  } as const;
  const phones = [
    [375, 812],
    [360, 640],
    [390, 844],
    [414, 896],
    [375, 667],
    [414, 736],
  ] as const;

  /** 標題在舞台上的矩形（CSS px）與設計畫布看得到的範圍 */
  const place = (l: HeroLocale, stage: { w: number; h: number }) => {
    const scene = heroScene('mob', l);
    const el = scene.elements.find((e) => e.id === 'title')!;
    const t = fitTransform(scene.design, stage, scene.fit, scene.anchor, scene.maxCrop);
    const k = el.keyframes[0]!;
    const [ax, ay] = el.sprite.anchor ?? [0.5, 1];
    const w = el.sprite.cellW * t.scale;
    const h = el.sprite.cellH * t.scale;
    const x = t.offsetX + k.x! * scene.design.w * t.scale - ax * w;
    const y = t.offsetY + k.y! * scene.design.h * t.scale - ay * h;
    return { el, rect: { x, y, w, h }, visible: visibleDesignRect(t, scene.design, stage) };
  };

  it.each(['zh', 'en'] as const)('%s：Pad 版影片、不變形', (l) => {
    const { el } = place(l, { w: 375, h: 812 });
    expect(el.sprite.src).toBe(`/img/hero/title${l === 'en' ? '_en' : ''}_pad.mp4`);
    expect(el.sprite.cellW / el.sprite.cellH).toBeCloseTo(1024 / 1364);
  });

  it.each(['zh', 'en'] as const)('%s：直式手機上高度頂滿、水平置中、左右裁切', (l) => {
    for (const [w, h] of phones) {
      const { rect } = place(l, { w, h });
      expect(rect.h).toBeCloseTo(h);
      expect(rect.y).toBeCloseTo(0);
      expect(rect.w).toBeGreaterThan(w);
      expect(rect.x + rect.w / 2).toBeCloseTo(w / 2);
    }
  });

  it.each(['zh', 'en'] as const)('%s：裁切後字完整留在看得到的範圍內（含橫拿手機）', (l) => {
    for (const [w, h] of [...phones, [667, 375]] as const) {
      const { rect, visible } = place(l, { w, h });
      const [x0, x1] = TEXT[l].x.map((f) => rect.x + f * rect.w);
      const [y0, y1] = TEXT[l].y.map((f) => rect.y + f * rect.h);
      expect(x0).toBeGreaterThanOrEqual(visible.x);
      expect(x1).toBeLessThanOrEqual(visible.x + visible.w);
      expect(y0).toBeGreaterThanOrEqual(visible.y);
      expect(y1).toBeLessThanOrEqual(visible.y + visible.h);
    }
  });
});
