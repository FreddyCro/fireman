// 座標是各斷點設計稿上的 px，以大圖上緣為 y=0。

import { SCROLL_TIMING } from '../scroll-timing';

/**
 * PC 拼貼框的寬度上限（設計師回饋 143「PC 超過 16:9 要滿版」，原本封頂 ULTRA_BREAKPOINTS 1920）。
 * 大圖起點是滿寬的空位（不封頂），縮回封頂、置中的拼貼框裡自己的格子（框的右上角）；縮小是線性的，
 * 視窗寬在封頂以內時格子右緣＝視窗右緣，縮的過程右緣一直貼齊。超過封頂，右緣會退到框邊，右邊露黑、越縮越寬
 * （2537 寬、封頂 1920 時縮完露 309px）。封頂提高到 2560（使用者決定，不完全拿掉）：常見寬螢幕都滿版，
 * 照片在 2560 時約為素材 1:1。寬於 2560 仍會露黑，最多 (vw − 2560) / 2。
 */
export const COLLAGE_PC_MAX_W = 2560;

/** 縮小後的位置是各斷點 stack 裡的 'hero'；圖說在滿版大圖（空位）的左下方，見 CAPTION */
export const HERO = { id: 'hero', src: '/img/ending/hero.png', w: 1280, h: 519, captionPad: 0 };

/**
 * 照片圖說（設計師回饋 1223 #59「中文版加上圖說」；文字在 locales 的 captions，英文稿沒有圖說）：
 * 緊貼在照片下緣、一行 20px，黑底與照片同寬（會蓋住疊在下面的照片），跟著照片一起淡入、疊放。
 * 字距、字色見 Ending.scss __caption。
 *
 * 左內距：pc／pad 照稿逐張給（CollagePhoto.captionPad，多半 0、少數 6，貼齊視窗左緣的蘆洲 16「不貼邊」）；
 * mob 照片全是滿版、左緣就是視窗邊，一律用 mobPad（比照蘆洲的 16）。
 */
export const CAPTION = {
  lineHeight: 20,
  mobPad: 16,
  /** mob 最後一張照片停在畫面底部時，圖說下方的留白（px，設計師回饋 12/24）；照片之間的間距不變 */
  mobBelow: 8,
};

/**
 * 大圖縮小定位的捲動區間（ScrollTrigger 以空位 `.sec-ending__hero` 為 trigger）：
 * start = `top <heroDockStartLine()>px`、end = `bottom <endLine>`。
 *
 * PC、Mob：start 是 `top top`（空位貼頂才開始縮），距離＝空位高 − 25vh，PC 16:9 約 47vh。
 * Pad（設計師回饋 143「PAD 第一張綁捲動縮小太快，要比照 PC」）：pad 畫面直長、空位矮（1024×1366 只有 30vh），
 * 照 `top top` 只剩約 5vh 就縮完。改成 end 不變（縮完的位置同原本），往前推 start，讓距離固定為 padVh。
 */
export const HERO_DOCK = {
  /** 結束：空位下緣捲到視窗這個比例的高度（三載具相同） */
  endLine: 0.25,
  /** pad 的縮小距離（vh）＝ PC 16:9 畫面的距離：空位高 519/1280 × 16/9 ≈ 72vh，減 endLine 25 */
  padVh: 47,
};

/** 空位上緣碰到視窗這條線（px，0＝頂）時開始縮小；vh＝視窗高、spacerH＝空位高（px） */
export function heroDockStartLine(bp: 'mob' | 'pad' | 'pc', vh: number, spacerH: number): number {
  if (bp !== 'pad') return 0;
  // end 時空位上緣在 vh × endLine − spacerH；往前推 padVh 就是 start。算出來小於 0（空位很高）時維持 top top，不會比原本縮得更快
  return Math.max(0, vh * (HERO_DOCK.endLine + HERO_DOCK.padVh / 100) - spacerH);
}

/**
 * 照片淡入的觸發線提早（設計師回饋 1223 第 58 列「PAD 後面的圖出現的時間點可以再提早一點」）：只有 Pad。
 *
 * 照片上緣過觸發線才淡入，三載具原本都是視窗中線（SCROLL_TIMING.focusLine）。拼貼隨視窗「寬」縮放，
 * PC 16:9 的拼貼框約 2 個畫面高，中線以下還沒出現的部分捲一下就補上；Pad 畫面直長、框不到 1 個畫面高
 * （768×1024 框 896 高），中線以下大半個拼貼的位置在畫面上卻還是黑的，要等它們一張張捲到中線。
 * （以捲動距離算，Pad 的「上一張 → 下一張」本來就比 PC 短，慢的是照片出現時在畫面上的位置。）
 *
 * 改法：Pad 的線往下移，讓「線到視窗底」這段（還沒出現的區域）以拼貼寬換算和 PC refAspect 畫面一樣大：
 *   PC：(1 − focusLine) × vh ＝ (1 − focusLine) × vw / refAspect；Pad 照同樣的 px／vw 比例
 *   提早量 lead（視窗高比例）＝ (1 − focusLine) × (1 − vw / (vh × refAspect))，夾在 0～max
 *   768×1024、1024×1366 約 0.29（線 50% → 79%）、834×1194 約 0.30；橫放（1024×768）約 0.13
 * 大圖縮小期間 lead 跟著縮小進度從 0 長到全額：還沒開始縮時跟原本一樣（不會在滿版大圖上提早疊照片），
 * 縮完才是全額。線只看捲動位置，所以照片出現的順序不變、不會一次跳出好幾張。
 *
 * 改回：padRevealLead 回傳 0（或 max 改 0），Pad 就回到中線。
 */
export const PAD_REVEAL_LEAD = {
  /** 比照的 PC 畫面比例（寬／高） */
  refAspect: 16 / 9,
  /** 提早量上限（視窗高比例）；0.5＝線在視窗底，照片一進畫面就淡入 */
  max: 0.5,
};

/** Pad 大圖縮完後的提早量（視窗高比例）；vw、vh＝視窗寬高 */
export function padRevealLead(vw: number, vh: number): number {
  const lead = (1 - SCROLL_TIMING.focusLine) * (1 - vw / (vh * PAD_REVEAL_LEAD.refAspect));
  return Math.min(PAD_REVEAL_LEAD.max, Math.max(0, lead));
}

/** 照片上緣過這條線（視窗高比例，0＝頂）就淡入；dockProgress＝大圖縮小進度 0～1（縮完之後是 1） */
export function revealLine(bp: 'mob' | 'pad' | 'pc', vw: number, vh: number, dockProgress: number): number {
  if (bp !== 'pad') return SCROLL_TIMING.focusLine;
  const p = Math.min(1, Math.max(0, dockProgress));
  return SCROLL_TIMING.focusLine + padRevealLead(vw, vh) * p;
}

/** 導購動態火：24fps、共 108 格（4.5 秒）；從頭播一次，之後在第 31 格（1 秒 07 格）～片尾（4 秒 12 格）循環 */
export const FIRE_LOOP = { src: '/img/ending/fire-loop', w: 302, h: 406, loopFrom: 31 / 24 };

/**
 * 導購依序出現（設計師回饋 1217「火球提早露餡了，先火球出現再依序出現文字標題、內文、訂閱按鈕（設定時間差）」）：
 * 點火（影片從第 0 格播，第 0 格全黑）後，標題、內文、訂閱按鈕依時間差淡入。依時間、不綁捲動：停在導購也一定會出現。
 * 影片 0.25 秒冒出火星、約 1 秒火球成形（loopFrom 1.29 秒開始循環）
 *
 * 1223 第 59 列「目前時間拖太長，不用等全部出現完才出現下一個」：順序不變，改成重疊——
 * 標題在火球成形途中（火星冒出後）就開始，內文、按鈕在上一項淡入約 4 成時接著開始。
 * 點火到按鈕完整出現 2.4 秒 → 1.55 秒（改前：標題 1.0 秒、內文 1.4 秒、按鈕 1.8 秒開始）
 *
 * 時間差從火球影片「真的開始播」算起（play() 成功），不是從點火（叫 play）算起：網路慢時影片晚到，
 * 文字也跟著晚，不會比火球先出現。影片一直沒開始就在 fallbackStartMs 後照樣開始算，標題最晚 maxTitleMs 出現（見 reveal-gate.ts）。
 * 減少動態時不播影片，文字隨導購直接出現。
 */
export const SUPPORT_REVEAL = {
  /** 影片開始播後多久開始淡入標題（ms） */
  textDelayMs: 450,
  /** 標題 → 內文 → 訂閱按鈕之間的時間差（ms）；小於 fadeMs 的一半＝上一項還在淡入時下一項就開始 */
  staggerMs: 250,
  /** 每一項淡入的長度（ms） */
  fadeMs: 600,
  /** 影片一直沒開始播時，點火後最晚多久出現標題（ms） */
  maxTitleMs: 1200,
};

/** 開始播後各項開始淡入的時間、按鈕完整出現的時間，與影片沒開始時的逾時（點火後，ms） */
export function supportRevealDelays() {
  const { textDelayMs, staggerMs, fadeMs, maxTitleMs } = SUPPORT_REVEAL;
  const title = textDelayMs;
  const body = title + staggerMs;
  const cta = body + staggerMs;
  return { title, body, cta, total: cta + fadeMs, fallbackStartMs: maxTitleMs - title };
}

export interface CollagePhoto {
  id: string;
  src: string;
  /** mob 裁切不同時另給一張 */
  srcMob?: string;
  /** pc／pad 圖說的左內距（px），沒給＝0；見 CAPTION */
  captionPad?: number;
}

export const PHOTOS: CollagePhoto[] = [
  { id: 'rest', src: '/img/ending/photo-jingpeng-rest.jpg', captionPad: 6 },
  { id: 'search', src: '/img/ending/photo-chengzhong-search.jpg' },
  { id: 'sleep', src: '/img/ending/photo-chengzhong-sleep.jpg' },
  { id: 'funeral', src: '/img/ending/photo-taichung-funeral.jpg', captionPad: 6 },
  { id: 'meifu', src: '/img/ending/photo-meifu.jpg', captionPad: 6 },
  { id: 'luzhou', src: '/img/ending/photo-luzhou.jpg', srcMob: '/img/ending/photo-luzhou-mob.jpg', captionPad: 16 },
  { id: 'quanzhou', src: '/img/ending/photo-quanzhou.jpg' },
  { id: 'search2', src: '/img/ending/photo-chengzhong-search2.jpg' },
  // 1221 補換：pcpad 版重新裁切；mob 另出一張（828×628、828×552＝mob 框 414 寬的 2 倍）
  { id: 'feili', src: '/img/ending/photo-feili.jpg', srcMob: '/img/ending/photo-feili-mob.jpg' },
  {
    id: 'sleep2',
    src: '/img/ending/photo-chengzhong-sleep2.jpg',
    srcMob: '/img/ending/photo-chengzhong-sleep2-mob.jpg',
  },
  { id: 'gear', src: '/img/ending/photo-jingpeng-gear.jpg' },
];

/** 最後一幕：最後一張照片捲到畫面中央時整個拼貼定住，照片全部淡出後才淡入導購 */
export const FINALE = {
  id: 'gear',
  /** 定住後多久才開始淡出 */
  holdVh: 60,
  /** 照片淡出 */
  outVh: 60,
  /** 導購淡入 */
  inVh: 50,
  /** 導購出現後再停多久才鬆開 */
  afterVh: 40,
};

export interface CollageRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CollageLayout {
  /** overlap：框上緣疊進大圖的高度；maxW 不給＝隨螢幕寬縮放 */
  frame: { x: number; y: number; w: number; h: number; overlap: number; maxW?: number };
  /** 陣列順序＝疊放順序；沒列到＝不顯示 */
  stack: CollageRect[];
}

export type Breakpoint = 'mob' | 'pad' | 'pc';

/** 縮小後壓在大圖左下角上面的照片（pc、pad 是 search）；沒有就是 undefined */
export function heroCaptionCover({ stack }: CollageLayout): CollageRect | undefined {
  const i = stack.findIndex((r) => r.id === HERO.id);
  const { x, y, h } = stack[i]!;
  const bottom = y + h;
  return stack.slice(i + 1).find((r) => r.x <= x && x < r.x + r.w && r.y <= bottom && bottom < r.y + r.h);
}

/**
 * 大圖圖說隨縮小進度 p（0～1）往右移的距離（px，設計師回饋 12/24「大圖縮小時，圖說要跟著移動」）：
 * 緊跟大圖左緣（縮小前後大圖下緣在同一高度，只需要水平移動）。
 * 縮完時大圖左下角壓在 search 底下，停在那裡會看不到字；所以圖說左緣碰到 search（已經在它底下）之後走快一點，
 * 從右側出來，縮完停在 search 右邊 HERO_CAPTION_GAP、大圖下緣。
 * heroEnd＝縮完的大圖左緣，cover＝heroCaptionCover 的左右緣，都從空位左緣算起。
 */
export function heroCaptionX(p: number, heroEnd: number, cover?: { left: number; right: number }): number {
  if (!cover || cover.left >= heroEnd) return heroEnd * p;
  const hit = cover.left / heroEnd;
  if (p <= hit) return heroEnd * p;
  return cover.left + ((cover.right + HERO_CAPTION_GAP - cover.left) * (p - hit)) / (1 - hit);
}
export const HERO_CAPTION_GAP = 6;

export const LAYOUTS: Record<Breakpoint, CollageLayout> = {
  // mob 大圖不縮，照片滿版往下排
  mob: {
    frame: { x: 0, y: 0, w: 414, h: 3849, overlap: 500 },
    stack: [
      { id: 'hero', x: 0, y: 0, w: 414, h: 500 },
      { id: 'rest', x: 0, y: 520, w: 414, h: 472 },
      { id: 'search', x: 0, y: 1012, w: 414, h: 384 },
      { id: 'funeral', x: 0, y: 1416, w: 414, h: 304 },
      { id: 'sleep', x: 0, y: 1740, w: 414, h: 445 },
      { id: 'luzhou', x: 0, y: 2205, w: 414, h: 466 },
      { id: 'sleep2', x: 0, y: 2691, w: 414, h: 276 },
      { id: 'feili', x: 0, y: 2987, w: 414, h: 314 },
      { id: 'gear', x: 0, y: 3321, w: 414, h: 528 },
    ],
  },
  // pad 稿（EN 2464:15993 大圖滿版、2464:16330 大圖縮小後）＝ pc × 0.6；跟 pc 一樣隨視窗寬等比放大
  pad: {
    frame: { x: 0, y: 193.2, w: 768, h: 896.4, overlap: 117.6 },
    stack: [
      { id: 'sleep', x: 39, y: 358.8, w: 118.8, h: 127.8 },
      { id: 'sleep2', x: 175.8, y: 772.2, w: 224.4, h: 149.4 },
      { id: 'luzhou', x: 0, y: 518.4, w: 243.6, h: 190.8 },
      { id: 'quanzhou', x: 333, y: 607.2, w: 178.8, h: 147 },
      { id: 'hero', x: 478.2, y: 193.2, w: 289.8, h: 117.6 },
      { id: 'funeral', x: 478.2, y: 434, w: 238.8, h: 175.2 },
      { id: 'meifu', x: 229.8, y: 448.2, w: 118.8, h: 172.8 },
      { id: 'search', x: 371.4, y: 289.2, w: 188.4, h: 174.6 },
      { id: 'search2', x: 649.2, y: 656.4, w: 118.8, h: 137.4 },
      { id: 'rest', x: 147.6, y: 248.4, w: 153, h: 174.6 },
      { id: 'feili', x: 455.4, y: 717.2, w: 202.2, h: 153.6 },
      { id: 'gear', x: 333, y: 958.8, w: 102.6, h: 130.8 },
    ],
  },
  // pc 稿：1280（EN 2464:2149 大圖滿版、2464:2276 大圖縮小後）、1920（2464:2987、2464:3011）＝ 1280 × 1.5，
  // 所以拼貼隨視窗寬等比放大，到 COLLAGE_PC_MAX_W（2560）為止。
  // 大圖縮小後落在原本大圖的右下角（y 322 + 高 196 ＝ 大圖底 518），框就從這裡開始
  pc: {
    frame: { x: 0, y: 322, w: 1280, h: 1494, overlap: 196, maxW: COLLAGE_PC_MAX_W },
    stack: [
      { id: 'sleep', x: 65, y: 598, w: 198, h: 213 },
      { id: 'sleep2', x: 293, y: 1287, w: 374, h: 249 },
      { id: 'luzhou', x: 0, y: 864, w: 406, h: 318 },
      { id: 'quanzhou', x: 555, y: 1012, w: 298, h: 245 },
      { id: 'hero', x: 797, y: 322, w: 483, h: 196 },
      { id: 'funeral', x: 797, y: 723, w: 398, h: 292 },
      { id: 'meifu', x: 383, y: 747, w: 198, h: 288 },
      { id: 'search', x: 619, y: 482, w: 314, h: 291 },
      { id: 'search2', x: 1082, y: 1094, w: 198, h: 229 },
      { id: 'rest', x: 246, y: 414, w: 255, h: 291 },
      { id: 'feili', x: 759, y: 1195, w: 337, h: 256 },
      { id: 'gear', x: 555, y: 1598, w: 171, h: 218 },
    ],
  },
};
