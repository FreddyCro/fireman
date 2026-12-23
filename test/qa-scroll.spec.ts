// 中英文切換後回到同一個位置（utils/qa-scroll.ts），所有讀者預設啟用
import { describe, expect, it } from 'vitest';
import {
  captureAnchor,
  keyOf,
  parseAnchor,
  reloadAnchor,
  resolveAnchor,
  sectionOfAnchor,
  type QaAnchor,
  type QaBox,
} from '../app/utils/qa-scroll';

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

  it('fixed 浮層（開場 Loading）只在其中一邊出現：不影響後面區塊的 index，照樣對得回去', () => {
    // 點 CH｜EN 時 Loading 已經移除；換頁後跳轉時 Loading 遮罩還在，排在 header 前面
    const withLoading = page([
      ['div.app-loading', 0, undefined, true], // fixed，不佔版面高度
      ['header.app-header', 60, undefined, true],
      ['section.sec-hero', 2000, [['div.paper-stage', 2000, [['div.paper-stage__stage', 800, undefined, true]]]]],
      ['section.sec-no-trapped', 1800, [['p.lead', 450], ['div.track', 1000], ['p.body', 350]]],
    ]);
    const zhTrackTop = 60 + 2000 + 300;
    const a = captureAnchor(zh, zhTrackTop + 400);
    expect(resolveAnchor(withLoading, a)).toBeCloseTo(60 + 2000 + 450 + 400);
  });

  it('參考線落在 sticky header（不往下鑽）：只用整頁比例還原，仍在頁首附近', () => {
    const a = captureAnchor(zh, 10);
    expect(a.path).toEqual([]);
    expect(resolveAnchor(en, a)).toBeCloseTo((10 / zh.height) * en.height);
    expect(resolveAnchor(en, a)).toBeLessThan(60);
  });
});

// 重新整理時瀏覽器只還原像素位置：上方延後 hydrate 的段落、案例區（active 放大會長高，重新整理後又收回去）
// 高度都和離開時不同，落點會偏幾十到幾百 px。改成離開時記錄錨點（pagehide），載入後照錨點對回去。
describe('重新整理還原位置（reloadAnchor）', () => {
  const anchor: QaAnchor = {
    path: [
      { index: 1, key: 'main.main-content' },
      { index: 3, key: 'section.sec-manpower' },
      { index: 1, key: 'div.mp-pingtung' },
    ],
    ratio: 0.4,
  };
  const saved = JSON.stringify({ path: '/en', anchor });

  it('parseAnchor：格式不對、壞掉的 JSON 都當作沒有', () => {
    expect(parseAnchor(JSON.stringify(anchor))).toEqual(anchor);
    expect(parseAnchor(null)).toBeNull();
    expect(parseAnchor('{')).toBeNull();
    expect(parseAnchor(JSON.stringify({ path: 'x', ratio: 0 }))).toBeNull();
  });

  it('只在重新整理、上一頁／下一頁回到同一頁時用；一般進站、換了頁面都不用', () => {
    expect(reloadAnchor(saved, '/en', 'reload')).toEqual(anchor);
    expect(reloadAnchor(saved, '/en', 'back_forward')).toEqual(anchor);
    expect(reloadAnchor(saved, '/en', 'navigate')).toBeNull();
    expect(reloadAnchor(saved, '/en', undefined)).toBeNull();
    expect(reloadAnchor(saved, '/', 'reload')).toBeNull();
    expect(reloadAnchor(null, '/en', 'reload')).toBeNull();
    expect(reloadAnchor('not json', '/en', 'reload')).toBeNull();
  });

  it('sectionOfAnchor：路徑上的 section.sec-<id> → id（決定要先 hydrate 到哪一段）', () => {
    expect(sectionOfAnchor(anchor)).toBe('manpower');
    expect(sectionOfAnchor({ path: [{ index: 0, key: 'section.sec-no-trapped' }], ratio: 0 })).toBe('no-trapped');
    expect(sectionOfAnchor({ path: [], ratio: 0 })).toBeUndefined();
  });
});
