// 04 四縣市地圖的鄉鎮彈出視窗：指標事件 → 顯示／隱藏（app/utils/04.manpower/mapPopup.ts）
import { describe, expect, it } from 'vitest';
import { mapPopupAction, type MapPopupEvent } from '../app/utils/04.manpower/mapPopup';

/** 依序套用事件，回傳每一步之後彈出視窗是否顯示 */
function run(events: MapPopupEvent[], visible = false): boolean[] {
  return events.map((e) => {
    const action = mapPopupAction(e);
    if (action === 'show') visible = true;
    else if (action === 'hide') visible = false;
    return visible;
  });
}

// 手機點一下鄉鎮的事件順序：按下時 pointerenter（鄉鎮與地圖帶），
// 放開後 pointerleave（鄉鎮與地圖帶，觸控指標放開就算離開），之後才是模擬的 click
const tap = (pointerType: string): MapPopupEvent[] => [
  { type: 'enter', pointerType },
  { type: 'leave', pointerType },
  { type: 'leave', pointerType },
  { type: 'tap' },
];

describe('觸控（#142 手機點地圖時彈出視窗閃一下）', () => {
  it('點一下：彈出視窗只出現一次，不會先出現、消失再出現', () => {
    const seq = run(tap('touch'));
    expect(seq.at(-1)).toBe(true);
    // 一旦出現就不再消失
    expect(seq.slice(seq.indexOf(true))).not.toContain(false);
  });

  it('已經開著時再點（同一個或另一個鄉鎮）：全程不會消失', () => {
    expect(run(tap('touch'), true)).not.toContain(false);
  });

  it('按住後拖動捲頁（pointercancel → pointerleave）不會留下彈出視窗', () => {
    expect(run([{ type: 'enter', pointerType: 'touch' }, { type: 'move', pointerType: 'touch' }, { type: 'leave', pointerType: 'touch' }])).toEqual([
      false,
      false,
      false,
    ]);
  });

  it('點地圖帶的空白處會關掉', () => {
    expect(run([{ type: 'dismiss' }], true)).toEqual([false]);
  });

  it('觸控筆比照觸控', () => {
    expect(run(tap('pen'), true)).not.toContain(false);
  });
});

describe('滑鼠 hover（桌機行為不變）', () => {
  it('移進鄉鎮出現、跟著移動、移出消失', () => {
    expect(
      run([
        { type: 'enter', pointerType: 'mouse' },
        { type: 'move', pointerType: 'mouse' },
        { type: 'leave', pointerType: 'mouse' },
      ]),
    ).toEqual([true, true, false]);
  });

  it('enter／move 回傳 show（每次都更新位置）', () => {
    expect(mapPopupAction({ type: 'enter', pointerType: 'mouse' })).toBe('show');
    expect(mapPopupAction({ type: 'move', pointerType: 'mouse' })).toBe('show');
  });

  it('點鄉鎮也會顯示', () => {
    expect(run([{ type: 'tap' }])).toEqual([true]);
  });
});
