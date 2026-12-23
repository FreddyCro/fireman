import { describe, expect, it } from 'vitest';
import { TRACK_VH as NO_TRAPPED_TRACK } from '../app/utils/02.no-trapped/fireChart';
import { TRACK_VH as VIOLATION_TRACK } from '../app/utils/03.violation/fireChart';
import { stagePos } from '../app/utils/04.manpower/chartDots';
import { pinFadeOpacity } from '../app/composables/usePinFade';
import {
  enterEarlyLeadPx,
  enterLeadPx,
  leadScale,
  lineRootMargin,
  PIN_TEXT_TRACK,
  PIN_TITLE_TRACK,
  pinFadeTrack,
  prevContentOf,
  SCROLL_TIMING,
} from '../app/utils/scroll-timing';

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

// 1223 第 80 列：上面的文字走到畫面一半，03、04 章節大標就開始進場
describe('章節大標提前進場（enterEarly）', () => {
  it('上一段內容底緣捲到視窗一半時開始', () => {
    expect(SCROLL_TIMING.titleEnterLine).toBe(0.5);
    // PC 900 高、02 圖集底緣到 03 跑道 192：跑道上緣在 450 + 192 = 642 時開始
    expect(enterLeadPx(900, 0.5, 192)).toBe(642);
    // 負值夾成 0（＝貼頂才開始）
    expect(enterLeadPx(900, 0.5, -600)).toBe(0);
  });

  it('提前 lead 後：淡入、全清長度與淡出位置（px）不變', () => {
    const vh = 9;
    const dist = (PIN_TITLE_TRACK.trackVh - 100) * vh; // 140vh
    const lead = 642;
    const k = leadScale(lead, dist);
    const total = lead + dist;
    const fade = {
      fadeInTo: PIN_TITLE_TRACK.fadeInTo * k,
      fadeOutAt: 1 - (1 - PIN_TITLE_TRACK.fadeOutAt) * k,
    };
    const at = (px: number) => pinFadeOpacity(px / total, fade); // px：從新起點捲了多少
    expect(at(0)).toBe(0);
    expect(at(SCROLL_TIMING.pinFadeVh * vh)).toBeCloseTo(1); // 28vh 淡入完成
    expect(at(lead)).toBe(1); // 跑道貼頂（原本才開始淡入）時已完整顯示
    expect(at(total - SCROLL_TIMING.pinFadeVh * vh)).toBeCloseTo(1); // 淡出起點不動
    expect(at(total - (SCROLL_TIMING.pinFadeVh / 2) * vh)).toBeCloseTo(0.5);
    expect(at(total)).toBe(0);
    // 全清：從新起點 63vh
    expect(PIN_TITLE_TRACK.clearAt * k * total).toBeCloseTo(SCROLL_TIMING.pinTitle.clearVh * vh);
  });

  it('lead 0 時比例不變', () => {
    expect(leadScale(0, 1260)).toBe(1);
    expect(leadScale(-10, 1260)).toBe(1);
  });

  it('上一段內容：section 第一個子元素 → 上一個 section 的最後一塊', () => {
    type Fake = { name: string; previousElementSibling: Fake | null; parentElement: Fake | null; lastElementChild: Fake | null };
    const el = (name: string): Fake => ({ name, previousElementSibling: null, parentElement: null, lastElementChild: null });
    const find = (f: Fake) => (prevContentOf(f as unknown as Element) as unknown as Fake | null)?.name;
    const prevSec = el('sec-no-trapped');
    prevSec.lastElementChild = el('gallery');
    const sec = el('sec-violation');
    sec.previousElementSibling = prevSec;
    const title = el('violation-title');
    title.parentElement = sec;
    expect(find(title)).toBe('gallery');
    // 有前一個兄弟：取兄弟（沒有子元素就取它本身）
    title.previousElementSibling = el('text');
    expect(find(title)).toBe('text');
    // 找不到：null（lead 回 0，退回貼頂才開始）
    expect(find(el('orphan'))).toBeUndefined();
  });
});

// 1223 第 80 列追加：02 超哥引言（ui/PinText blur）也在「3 搶救財物」後兩段的底緣捲到視窗一半時開始進場
describe('02 超哥引言提前進場（PinText enterEarly）', () => {
  type Box = { top: number; bottom: number };
  type Fake = {
    previousElementSibling: Fake | null;
    parentElement: Fake | null;
    lastElementChild: Fake | null;
    getBoundingClientRect: () => Box;
  };
  const node = (box: Box = { top: 0, bottom: 0 }): Fake => ({
    previousElementSibling: null,
    parentElement: null,
    lastElementChild: null,
    getBoundingClientRect: () => box,
  });

  it('lead＝視窗高 × titleEnterLine ＋ 上一段最後一段文字底緣到跑道的距離（__text 的 margin-bottom 40）', () => {
    const text = node();
    text.lastElementChild = node({ top: -300, bottom: 100 }); // 最後一個 <p>
    const track = node({ top: 140, bottom: 140 + 1642 });
    track.previousElementSibling = text;
    const el = track as unknown as Element;
    expect(enterEarlyLeadPx(el, 720)).toBe(720 * SCROLL_TIMING.titleEnterLine + 40);
    expect(enterEarlyLeadPx(el, 720, 0.25)).toBe(180 + 40);
  });

  it('找不到上一段內容、或沒有元素時回 0（＝貼頂才開始）', () => {
    expect(enterEarlyLeadPx(null, 720)).toBe(0);
    expect(enterEarlyLeadPx(node() as unknown as Element, 720)).toBe(0);
  });

  it('PinText 跑道提前 lead 後：淡入 28、全清 54 從新起點算，淡出位置不動', () => {
    const vh = 7.2;
    const dist = (PIN_TEXT_TRACK.trackVh - 100) * vh; // 128vh
    const lead = 720 * SCROLL_TIMING.titleEnterLine + 40;
    const k = leadScale(lead, dist);
    const total = lead + dist;
    const fade = {
      fadeInTo: PIN_TEXT_TRACK.fadeInTo * k,
      fadeOutAt: 1 - (1 - PIN_TEXT_TRACK.fadeOutAt) * k,
    };
    const at = (px: number) => pinFadeOpacity(px / total, fade);
    expect(at(0)).toBe(0);
    expect(at(SCROLL_TIMING.pinFadeVh * vh)).toBeCloseTo(1);
    expect(at(lead)).toBe(1); // 跑道貼頂（原本才開始淡入）時已完整顯示
    expect(at(total - SCROLL_TIMING.pinFadeVh * vh)).toBeCloseTo(1); // 淡出起點：貼頂後 100vh，不動
    expect(at(total)).toBe(0);
    expect(PIN_TEXT_TRACK.clearAt * k * total).toBeCloseTo(SCROLL_TIMING.pinText.clearVh * vh);
  });
});
