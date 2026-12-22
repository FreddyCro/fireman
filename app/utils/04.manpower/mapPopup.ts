// 04 四縣市地圖：鄉鎮彈出視窗什麼時候顯示／隱藏（ManpowerMaps.vue 用）
//
// 滑鼠：hover 顯示、跟著指標移動、移出隱藏。
// 觸控／觸控筆：只看 click。手機點一下的事件順序是
//   pointerenter → pointerdown → pointerup → pointerleave（放開就算離開）→ …模擬滑鼠事件 → click
// 若觸控的 pointerleave 也會隱藏，就變成「按下出現 → 放開消失 → click 又出現」，畫面閃一下（#142）。
// 觸控的 enter／move 也不顯示：按住拖動捲頁時 pointercancel 後沒有 click，不能留下彈出視窗。

export type MapPopupEvent =
  /** 鄉鎮的 pointerenter／pointermove（只有中間那張） */
  | { type: 'enter' | 'move'; pointerType: string }
  /** 鄉鎮或地圖帶的 pointerleave */
  | { type: 'leave'; pointerType: string }
  /** 點中間那張的鄉鎮 */
  | { type: 'tap' }
  /** 點地圖帶其他地方（空白、旁邊的圖、箭頭） */
  | { type: 'dismiss' };

export type MapPopupAction = 'show' | 'hide' | 'keep';

/** 會 hover 的指標：只有滑鼠（觸控筆的 hover 不一定有，比照觸控用點的） */
const hovers = (pointerType: string) => pointerType === 'mouse';

export function mapPopupAction(e: MapPopupEvent): MapPopupAction {
  switch (e.type) {
    case 'enter':
    case 'move':
      return hovers(e.pointerType) ? 'show' : 'keep';
    case 'leave':
      return hovers(e.pointerType) ? 'hide' : 'keep';
    case 'tap':
      return 'show';
    case 'dismiss':
      return 'hide';
  }
}
