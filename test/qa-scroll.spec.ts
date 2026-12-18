// ?qa：中英文切換後回到同一個位置（utils/qa-scroll.ts）
import { describe, expect, it } from 'vitest';
import { captureAnchor, isQa, keyOf, resolveAnchor, type QaBox } from '../app/utils/qa-scroll';

/** 依序往下排的區塊：[key, 高度, 子區塊?, skip?] */
type Spec = [string, number, Spec[]?, boolean?];
function build(specs: Spec[], top = 0): QaBox[] {
  let y = top;
  return specs.map(([key, height, kids, skip]) => {
    const box: QaBox = { top: y, height, key, skip, children: () => build(kids ?? [], box.top) };
    y += height;
    return box;
  });
}
const page = (specs: Spec[]): QaBox => {
  const children = build(specs);
  const height = children.reduce((s, c) => s + c.height, 0);
  return { top: 0, height, key: 'body', children: () => children };
};

describe('isQa', () => {
  it('網址有 qa 才啟用，可以和其他參數並存', () => {
    expect(isQa('?qa')).toBe(true);
    expect(isQa('?debug&qa')).toBe(true);
    expect(isQa('?qa=1')).toBe(true);
    expect(isQa('?debug')).toBe(false);
    expect(isQa('')).toBe(false);
  });
});

describe('keyOf', () => {
  it('只取標籤＋第一個 class（捲動中動態加上的狀態 class 不影響比對）', () => {
    expect(keyOf('SECTION', 'sec-hero')).toBe('section.sec-hero');
    expect(keyOf('DIV', '  mp-step mp-step--active ')).toBe('div.mp-step');
    expect(keyOf('P', '')).toBe('p');
  });
});

describe('captureAnchor／resolveAnchor', () => {
  // 中文：文字段落比較矮；跑道（vh 寫死）中英文一樣高
  const zh = page([
    ['header.app-header', 60, undefined, true],
    ['section.sec-hero', 2000, [['div.paper-stage', 2000, [['div.paper-stage__stage', 800, undefined, true]]]]],
    ['section.sec-no-trapped', 1500, [['p.lead', 300], ['div.track', 1000], ['p.body', 200]]],
  ]);
  const en = page([
    ['header.app-header', 60, undefined, true],
    ['section.sec-hero', 2000, [['div.paper-stage', 2000, [['div.paper-stage__stage', 800, undefined, true]]]]],
    ['section.sec-no-trapped', 1800, [['p.lead', 450], ['div.track', 1000], ['p.body', 350]]],
  ]);

  it('跑道裡：不鑽進 sticky 舞台，停在跑道算百分比；換語系後是同一格', () => {
    const y = 60 + 1234;
    const a = captureAnchor(zh, y);
    expect(a.path.map((s) => s.key)).toEqual(['section.sec-hero', 'div.paper-stage']);
    expect(resolveAnchor(en, a)).toBeCloseTo(y);
  });

  it('文字較長的段落後面：跑道內的相對位置不變，像素位置跟著英文多出來的高度往後移', () => {
    // 中文 track 從 60+2000+300 開始，捲到 track 的 40%
    const zhTrackTop = 60 + 2000 + 300;
    const a = captureAnchor(zh, zhTrackTop + 400);
    expect(a.path.at(-1)!.key).toBe('div.track');
    expect(a.ratio).toBeCloseTo(0.4);
    const enTrackTop = 60 + 2000 + 450;
    expect(resolveAnchor(en, a)).toBeCloseTo(enTrackTop + 400);
  });

  it('一般段落：落在同一段的同一個比例', () => {
    const a = captureAnchor(zh, 60 + 2000 + 150); // 中文 lead 的一半
    expect(resolveAnchor(en, a)).toBeCloseTo(60 + 2000 + 225); // 英文 lead 的一半
  });

  it('結構對不上（換語系後少了一層）：停在最後一層對得上的區塊頂端', () => {
    const a = captureAnchor(zh, 60 + 2000 + 300 + 10);
    const changed = page([
      ['header.app-header', 60, undefined, true],
      ['section.sec-hero', 2000],
      ['section.sec-no-trapped', 1800, [['p.other', 1800]]],
    ]);
    expect(resolveAnchor(changed, a)).toBe(60 + 2000);
  });

  it('參考線落在 sticky header（不往下鑽）：只用整頁比例還原，仍在頁首附近', () => {
    const a = captureAnchor(zh, 10);
    expect(a.path).toEqual([]);
    expect(resolveAnchor(en, a)).toBeCloseTo((10 / zh.height) * en.height);
    expect(resolveAnchor(en, a)).toBeLessThan(60);
  });
});
