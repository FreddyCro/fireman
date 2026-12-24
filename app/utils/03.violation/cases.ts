// 03 工安違法事實：屏東明揚、桃園敬鵬案例右欄的素材（中英文共用；英文另有圖的 item 用 en 覆蓋）。文字在 locales/{zh,en}/section-violation.json 的 cases.<id>，以 id 對應。
// 設計稿 1110 定版。檔名對應注意：pic0106a 的焦點圖是 pic0105b；pic0105a 的焦點圖是 pic0105a-focus_pcpad。
// 焦點圖檔名帶 _pcpad 的兩張（pic0103b、pic0105a-focus）mob 也用（設計師回饋 #137：手機放大時也要換成資訊聚焦的圖）。
import type { CaseLayout } from '~/utils/case-story';

export const CASES: CaseLayout[] = [
  {
    // 報告標題 → 報告（主要成因）→ 倉庫堆放情境圖（a→b＋溫度計）→ 報告（安全資料表）→ 報告（隱匿超量存放）
    id: 'pingtung',
    items: [
      { kind: 'heading', id: 'heading' },
      {
        kind: 'doc',
        id: 'cause',
        src: '/img/violation/pic0103.jpg',
        focus: '/img/violation/pic0103b_pcpad.jpg',
        ratio: '800/634',
      },
      {
        kind: 'steps',
        id: 'storage',
        // 1209 定稿改兩段：a 棧板整齊堆放（倉庫_BF）→ b 起火（倉庫_AF）；溫度計照稿 P01、P02
        srcs: ['/img/violation/pic0104a.jpg', '/img/violation/pic0104b.jpg'],
        ratio: '626/508',
        thermometer: [
          [64, 100],
          [0, 64],
        ],
      },
      {
        kind: 'doc',
        id: 'sds',
        src: '/img/violation/pic0105a.jpg',
        focus: '/img/violation/pic0105a-focus_pcpad.jpg',
        ratio: '800/774',
      },
      {
        kind: 'doc',
        id: 'conceal',
        src: '/img/violation/pic0106a.jpg',
        focus: '/img/violation/pic0105b.jpg',
        ratio: '800/624',
      },
    ],
  },
  {
    // 報告標題 → 報告（防火區劃破壞）→ 延燒路徑圖（正常 a → 破壞後 b）→ 風管照（疊字＋箭頭）→ 廠房照（疊字＋箭頭）
    id: 'taoyuan',
    items: [
      { kind: 'heading', id: 'heading' },
      {
        kind: 'doc',
        id: 'report',
        src: '/img/violation/pic0202a.jpg',
        focus: '/img/violation/pic0202b.jpg',
        ratio: '800/904',
        // 焦點圖底部是放大的重點句：EN 稿（2813:691）把翻譯框上移到灰色段落的下緣，框底在 451 / 565
        translation: { bottom: ((565 - 451) / 565) * 100 },
      },
      {
        kind: 'steps',
        id: 'spread',
        srcs: ['/img/violation/pic0203a.jpg', '/img/violation/pic0203b.jpg'],
        ratio: '724/828',
      },
      {
        kind: 'photo',
        id: 'ducts',
        src: '/img/violation/pic0204.jpg',
        ratio: '800/1192',
        // 設計師回饋 #47（1223 稿「案件三照片圖說」）：兩階段切換，捲過一半才壓暗（黑 45%）並出現疊字與箭頭。
        // 疊字字級固定（見 CaseStory.scss __overlay--fixed），x、y 是文字塊中心；箭頭位置微調，各版稍有縮放、旋轉。
        // pc/pad 稿照片 400×596：
        //   中文 字 (80–310, 241–273)；上箭頭框 (164, 176) 寬 70.7；下箭頭框 (213, 274) 寬 59.7（稿上縮到 84%）
        //   英文 字 (101–287, 224–276) 兩行；上箭頭框 (160, 149) 寬 56.2、順轉 14°；下箭頭框 (221, 281) 寬 68.5
        // mob 稿照片 262×390：
        //   中文 字 (31–232, 144–172)；上箭頭框 (110, 96.5)、下箭頭框 (122, 180)，大小同比例
        //   英文 字 (44–230, 141–193) 兩行；上箭頭框 (95, 92)；下箭頭框 (145, 194)、順轉 18°
        reveal: { dim: 0.45 },
        overlayText: {
          fixed: true,
          x: 48.8,
          y: 43.1,
          en: { x: 48.6, y: 41.95 },
          mob: { x: 50.3, y: 40.4, en: { x: 52.3, y: 42.7 } },
        },
        arrows: [
          {
            src: '/img/violation/arrow0204wup.svg',
            x: 40.95,
            y: 29.5,
            w: 17.7,
            en: { x: 40, y: 25, w: 14.05, r: 14 },
            mob: { x: 42, y: 24.7, w: 17, r: 0, en: { x: 36.4, y: 23.6 } },
          },
          {
            src: '/img/violation/arrow0204wdown.svg',
            x: 53.35,
            y: 46,
            w: 14.9,
            en: { x: 55.2, y: 47.15, w: 17.1 },
            mob: { x: 46.6, y: 46, w: 17.75, en: { x: 55.2, y: 49.7, r: 18.4 } },
          },
        ],
      },
      {
        kind: 'photo',
        id: 'outside',
        src: '/img/violation/pic0205.jpg',
        // #139／#48「中英文全載具素材重出」：中英文都用 1222 交件的乾淨版（800×1184，沒有左上角樹葉和頂端白邊；
        // 比舊照片上方多 92px 天空，其餘畫面相同、整張往下移 92px）。1222 原本只給英文用（pic0205_en，已移除）。
        ratio: '800/1184',
        // 設計師回饋 #48（1223 稿「案件三照片圖說」）：同 03 兩階段切換，捲過一半才出現疊字與箭頭，但不壓暗。
        // 疊字黑色粗體、字級固定（見 CaseStory.scss __overlay--ink），x、y 是文字塊左上角；箭頭移到字下方、不擋字。
        // 1223 稿還是舊照片（pc/pad 400×546、mob 262×357.6），位置照稿量、y 加上新照片多出的天空
        // （pc/pad 46、mob 30.13 設計 px），換算成新照片（pc/pad 400×592、mob 262×387.76）的百分比，留在建築物同一個位置：
        // pc/pad 稿：
        //   中文 字 (36, 19) 兩行（文案 \n）；箭頭框 (59, 88) 寬 106.5
        //   英文 字 (30, 17) 框寬 244 換三行；箭頭框 (57.9, 105) 寬 104.7
        // mob 稿：
        //   中文 字 (20, 11)；箭頭框 (38, 70) 寬 69.7
        //   英文 字 (20, 12) 框寬 180 換四行；箭頭框 (35, 119.8) 寬 69.7
        //   設計師回饋（12/24）：mob 箭頭上移，y 改成中文 53.6、英文 94；文字改以箭頭上緣為基準、固定停在上方 11px
        //   （照片縮放時字級不變，用照片比例定位間距會跑掉），所以 mob 文字的 y ＝ 箭頭的 y。pc/pad 不變
        reveal: {},
        overlayText: {
          fixed: true,
          origin: 'start',
          ink: true,
          x: 9,
          y: 10.98,
          en: { x: 7.5, y: 10.64, wrap: 244 },
          mob: { x: 7.63, y: 21.6, en: { y: 32, wrap: 180 } },
        },
        arrows: [
          {
            src: '/img/violation/arrow0205b.svg',
            x: 14.75,
            y: 22.64,
            w: 26.63,
            en: { x: 14.48, y: 25.51, w: 26.18 },
            mob: { x: 14.5, y: 21.6, w: 26.6, en: { x: 13.36, y: 32 } },
          },
        ],
      },
    ],
  },
];
