// 座標是各斷點設計稿上的 px，以大圖上緣為 y=0。
import { ULTRA_BREAKPOINTS } from '~/utils/constants';

/** 縮小後的位置是各斷點 stack 裡的 'hero' */
export const HERO = { id: 'hero', src: '/img/ending/hero.png', w: 1280, h: 519 };

/** 導購動態火：24fps、共 108 格（4.5 秒）；從頭播一次，之後在第 31 格（1 秒 07 格）～片尾（4 秒 12 格）循環 */
export const FIRE_LOOP = { src: '/img/ending/fire-loop', w: 302, h: 406, loopFrom: 31 / 24 };

/**
 * 導購依序出現（設計師回饋 1217「火球提早露餡了，先火球出現再依序出現文字標題、內文、訂閱按鈕（設定時間差）」）：
 * 點火（影片從第 0 格播，第 0 格全黑）後，標題、內文、訂閱按鈕依時間差淡入。依時間、不綁捲動：停在導購也一定會出現。
 * 影片 0.25 秒冒出火星、約 1 秒火球成形（loopFrom 1.29 秒開始循環）
 */
export const SUPPORT_REVEAL = {
  /** 點火後多久開始淡入標題（ms） */
  textDelayMs: 1000,
  /** 標題 → 內文 → 訂閱按鈕之間的時間差（ms） */
  staggerMs: 400,
  /** 每一項淡入的長度（ms） */
  fadeMs: 600,
};

export interface CollagePhoto {
  id: string;
  src: string;
  /** mob 裁切不同時另給一張 */
  srcMob?: string;
  /** 框內隨捲動放大 */
  zoom?: boolean;
}

export const PHOTOS: CollagePhoto[] = [
  { id: 'rest', src: '/img/ending/photo-jingpeng-rest.jpg', zoom: true },
  { id: 'search', src: '/img/ending/photo-chengzhong-search.jpg' },
  { id: 'sleep', src: '/img/ending/photo-chengzhong-sleep.jpg', zoom: true },
  { id: 'funeral', src: '/img/ending/photo-taichung-funeral.jpg' },
  { id: 'meifu', src: '/img/ending/photo-meifu.jpg' },
  { id: 'luzhou', src: '/img/ending/photo-luzhou.jpg', srcMob: '/img/ending/photo-luzhou-mob.jpg' },
  { id: 'quanzhou', src: '/img/ending/photo-quanzhou.jpg' },
  { id: 'search2', src: '/img/ending/photo-chengzhong-search2.jpg' },
  // 1221 補換：pcpad 版重新裁切；mob 另出一張（828×628、828×552＝mob 框 414 寬的 2 倍）
  { id: 'feili', src: '/img/ending/photo-feili.jpg', srcMob: '/img/ending/photo-feili-mob.jpg' },
  {
    id: 'sleep2',
    src: '/img/ending/photo-chengzhong-sleep2.jpg',
    srcMob: '/img/ending/photo-chengzhong-sleep2-mob.jpg',
    zoom: true,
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
  // 所以拼貼隨視窗寬等比放大，到 1920 為止。
  // 大圖縮小後落在原本大圖的右下角（y 322 + 高 196 ＝ 大圖底 518），框就從這裡開始
  pc: {
    frame: { x: 0, y: 322, w: 1280, h: 1494, overlap: 196, maxW: ULTRA_BREAKPOINTS },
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
