// 02 無人受困的火場：台中案例右欄的素材（中英文共用）。文字在 locales/{zh,en}/section-no-trapped.json 的 cases.taichung，以 id 對應。
// 設計稿 1110 定版：右欄由上到下＝報導標題 → 剪報（active 換焦點圖）→ 空拍照 → 引述（只有 PC）→ 救災照。
// 設計師回饋（1203）：救災照（消防員射水）換成遺體移出時列隊敬禮的照片，附圖說（1203 稿 2900:864758）。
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
      // TODO 正式素材還沒交，先放 placeholder（比例照 1203 稿 500×281）；拿到檔案後換 src、照實際尺寸改 ratio
      { kind: 'photo', id: 'salute', src: '/img/no-trapped/pic0105-placeholder.svg', ratio: '500/281' },
    ],
  },
];
