// 02 無人受困的火場：台中案例右欄的素材（中英文共用）。文字在 locales/{zh,en}/section-no-trapped.json 的 cases.taichung，以 id 對應。
// 設計稿 1110 定版：右欄由上到下＝報導標題 → 剪報（active 換焦點圖）→ 空拍照 → 引述（只有 PC）→ 救災照。
import type { CaseLayout } from '~/utils/case-story';

export const CASES: CaseLayout[] = [
  {
    id: 'taichung',
    items: [
      { kind: 'heading', id: 'heading' },
      {
        kind: 'doc',
        id: 'clipping',
        src: '/img/no-trapped/pic0101.png',
        focus: '/img/no-trapped/pic0102.png',
        ratio: '808/827',
        // PNG 外圈有投影（焦點圖 1008×1030，逐像素量：紙面 x 4–1004、y 0–1022，第 1021 列是紙面邊緣的反鋸齒）：
        // 翻譯框貼齊紙面，不蓋到投影
        translation: { paper: { x: (4 / 1008) * 100, bottom: (8 / 1030) * 100 } },
      },
      { kind: 'photo', id: 'aerial', src: '/img/no-trapped/pic0104.jpg', ratio: '800/450' },
      { kind: 'photo', id: 'rescue', src: '/img/no-trapped/pic0103.jpg', ratio: '800/536' },
    ],
  },
];
