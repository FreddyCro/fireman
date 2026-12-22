// 04 人力吃緊：小分隊日常插畫分鏡（中英文共用）。設計見 architecture/2026-12-09-manpower-squad-illustration-design.md，
// Figma「小隊日常動態分鏡」2945:865037（1209 定稿）。說明文字在 locales/{zh,en}/section-manpower.json 的 illustration.lines。
//
// 素材：1209 交件九張＋1210 補的 4-2（人不見的宣導圖）共十張 1000×1000 完整原圖（三載具共用），
// 放大、橫移都由程式對原圖做（與設計師確認：放大圖不另出）。
// 鏡頭以「框內看得到原圖的哪一塊」表示（原圖寬高 = 1 的比例座標），和屏東地圖的 viewBox 補間同一個概念：
// 兩個鏡頭之間直接補間 x、y、size，放大、縮小、橫移都是同一件事。

const DIR = '/img/manpower';

/** 原圖，key 對應交件編號（pic03NN；030402 是 1210 補的 4-2） */
export const SQUAD_PICS = ['0301', '0302', '0303', '0304', '030402', '0305', '030502', '0306', '0307', '030702'] as const;
export type SquadPic = (typeof SQUAD_PICS)[number];
export const squadPicSrc = (pic: SquadPic) => `${DIR}/pic${pic}`;

/** 鏡頭：框內可見範圍的左上角與邊長（原圖比例座標；可超出 0～1，超出處露出黑底） */
export interface Camera {
  x: number;
  y: number;
  size: number;
}

export const FULL: Camera = { x: 0, y: 0, size: 1 };

/**
 * 放大後的可見邊長：Figma 分鏡每個放大格都是 500 框內原圖 866.7×866.7（173.34%），
 * 可見 500 / 866.7 = 原圖的 57.69%（約 1.733 倍）。所有放大格倍率相同。
 */
const ZOOM = 500 / 866.7;

/** Figma 放大格的 crop（原圖 1000px 座標的可見範圍左上角） */
const zoomAt = (x: number, y: number): Camera => ({ x: x / 1000, y: y / 1000, size: ZOOM });

export const CAMERAS = {
  /** 2-2 汽車 */
  car: zoomAt(152.5, 378.4),
  /** 3-1 保修廠的大車：框超出原圖左緣約 5%，原圖邊緣本來就近黑，照 Figma 不夾 */
  garage: zoomAt(-52.0, 281.3),
  /** 4-1 宣導 */
  outreach: zoomAt(312.2, 361.8),
  /** 5-3 救護車 */
  ambulance: zoomAt(37.0, 332.4),
  /** 6-1、7-1、7-2 值班台（三格同一個位置，原地交叉淡化） */
  desk: zoomAt(270.0, 417.0),
} satisfies Record<string, Camera>;

/**
 * 一格捲動段落。
 * - pic：這段的圖；loop 有值時與 loop 交替淡入淡出（7-1 ↔ 7-2）
 * - then：到位後停 swapHold 秒、自動用 swapFade 換成這張，不需捲動（4-1 → 4-2「0.3 秒淡入淡出換圖表現人去開會離開」）
 * - cam：這段最後停在的鏡頭
 * - zoomIn：進段時先停在原圖（FULL），隔 1 秒再放大到 cam（2-1 → 2-2、5-2 → 5-3「相同圖 隔一秒後放大」）
 * - weight：跑道長度（1 ＝ 基本格）；先停 1 秒再放大的段落拉長，一般捲動速度下看得完
 */
export interface SquadBeat {
  text: number;
  pic: SquadPic;
  loop?: SquadPic;
  then?: SquadPic;
  cam: Camera;
  zoomIn?: boolean;
  weight: number;
}

/**
 * 分鏡（Figma 欄 1～7；欄 5 的兩格共用同一句說明）：
 * 1-1 全景 → 2-1 汽車標橘、停 1 秒放大（2-2）→ 向左橫移淡出接 3-1 → 向右橫移淡出接 4-1
 * → 停 1 秒、0.3 秒淡化換 4-2（1210 新增）→ 縮回原圖再淡出接 5-1 → 淡入淡出接 5-2、停 1 秒放大（5-3）→ 向右橫移淡出接 6-1 → 原地淡入淡出接 7-1 ↔ 7-2 循環
 */
export const SQUAD_BEATS: SquadBeat[] = [
  { text: 0, pic: '0301', cam: FULL, weight: 1 },
  { text: 1, pic: '0302', cam: CAMERAS.car, zoomIn: true, weight: 1.5 },
  { text: 2, pic: '0303', cam: CAMERAS.garage, weight: 1 },
  { text: 3, pic: '0304', then: '030402', cam: CAMERAS.outreach, weight: 1.5 },
  { text: 4, pic: '0305', cam: FULL, weight: 1 },
  { text: 4, pic: '030502', cam: CAMERAS.ambulance, zoomIn: true, weight: 1.5 },
  { text: 5, pic: '0306', cam: CAMERAS.desk, weight: 1 },
  // 7-x 閃爍：原本 1.5 格讓循環看得到，#140 改 1 格（80vh），出現後少捲 40vh 就接到下一段內文
  { text: 6, pic: '0307', loop: '030702', cam: CAMERAS.desk, weight: 1 },
];

/** 時間（秒）：鏡頭補間比照屏東地圖（PINGTUNG_CAMERA.duration）；淡化同 $mp-fade-slow */
export const SQUAD_TIMING = {
  camera: 1.2,
  fade: 0.6,
  /** 「相同圖 隔一秒後放大」（2-1、5-2） */
  hold: 1,
  /** 4-1 到位（轉場完全走完）後停多久才換 4-2（1217 設計回饋：1 秒 → 0.3 秒） */
  swapHold: 0.3,
  /** 4-1 → 4-2 自動換圖（1210 設計回饋） */
  swapFade: 0.3,
  /** 7-1 ↔ 7-2 每張停留（1210 設計回饋：閃爍間隔改 0.3 秒） */
  loopHold: 0.3,
  /** 7-1 ↔ 7-2 的淡入淡出：比停留短，看起來是閃爍 */
  loopFade: 0.15,
};

export const SQUAD_TRACK_WEIGHT = SQUAD_BEATS.reduce((s, b) => s + b.weight, 0);

/** 捲動進度 0～1 → 第幾段（依 weight 分配跑道） */
export function beatAt(progress: number, beats: SquadBeat[] = SQUAD_BEATS): number {
  const total = beats.reduce((s, b) => s + b.weight, 0);
  let acc = 0;
  for (let i = 0; i < beats.length; i++) {
    acc += beats[i]!.weight;
    if (progress * total < acc) return i;
  }
  return beats.length - 1;
}

/**
 * 鏡頭 → CSS transform（套在原圖疊層上，transform-origin 左上）：
 * 放大 1/size 倍，再把可見範圍左上角移到框的左上。translate 的 % 相對疊層自身（＝框）大小。
 */
export function cameraTransform(c: Camera): string {
  const s = 1 / c.size;
  return `translate(${-c.x * s * 100}%, ${-c.y * s * 100}%) scale(${s})`;
}

/**
 * 舞台底部、插畫框下方的空白（px）。舞台 100svh、說明＋插畫垂直置中，框下方留著約半個畫面的空白；
 * 跑道用等量的負 margin-bottom 吃掉，pin 放開時下一段內文剛好在插畫下方 80（#140）。
 * 說明行數隨語言、寬度、字型而變，CSS 算不出來，由元件量測（ManpowerIllustration.vue updateTail）。
 * frameBottom：框底距舞台頂端；內容超出舞台時回傳 0（不把內文往下推）
 */
export const squadStageTail = (stageHeight: number, frameBottom: number) =>
  Math.max(0, stageHeight - frameBottom);

/** 兩個鏡頭是否相同（判斷要不要動鏡頭） */
export const sameCamera = (a: Camera, b: Camera) => a.x === b.x && a.y === b.y && a.size === b.size;
