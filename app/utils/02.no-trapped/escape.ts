// 02「超哥故事」捲動動畫：無人受困的工廠裡死裡逃生。設計見 architecture/archive/2026-11-16-no-trapped-escape-design.md，
// 轉場規則與時間點見 architecture/no-trapped-escape-transitions.md（改時間軸時一併更新）。
// 分鏡來自 Figma「定版1106 (CH)」的「PC插畫編排」；Pad／Mob 沒有分鏡，依素材尺寸排。
// 素材是逐格分開的插畫（SpriteConfig.srcs）：「輪播」用 time loop，「播一次」綁捲動（scroll + range）。
// 文字在 NoTrappedEscape.vue 的 DOM overlay，與畫面同一條進度軸。
import { deviceOfWidth, type Device } from '../get-device';
import { STAIR_EDGE } from '../paper-scroll/edge-mask';
import { EPS, presenceOf, timeline } from '../paper-scroll/timeline';
import type { ElementConfig, Keyframe, SceneConfig, SpriteConfig } from '../paper-scroll/types';

/**
 * 邊緣模糊遮罩（設計師回饋 FEEDBACK_1 超哥-4「有色差的邊緣寫遮罩，參考樓梯的效果」）：
 * 圖的邊緣亮度不是 0（火燒工廠 8～9、走廊 7～20），黑底上會看到方框，所以四邊淡出成透明。
 * 比例與顆粒仿樓梯圖畫在圖裡的暗角；樓梯本身已經有、不重複套；白底的逃跑段（6-1～6-3）不套（往黑淡出會變黑框）。
 */
export const ESCAPE_EDGE = STAIR_EDGE;

/**
 * 樓梯上下緣淡入底色的帶寬（設計畫布高的比例，見 ElementConfig.designFade）。
 * 設計師回饋 1222「上下遮罩改成像 mp-illustration 的遮罩，有顆粒感」：顆粒強度同 STAIR_EDGE（原本是平滑漸層）
 */
export const STAIR_DESIGN_FADE = { top: 0.15, bottom: 0.15, grain: STAIR_EDGE.grain };

export type EscapeDevice = Device;

export const escapeDeviceOf = deviceOfWidth;

const DIR = '/img/no-trapped/escape';

/**
 * 跑道長度（vh）；1217 開關門加上暗燈關門，門之後整段往後挪 140vh（2520 → 2660）；
 * 1217 逃跑 6-1 多停一格（見 RUN_PLAY），逃跑之後再往後挪 100vh（2660 → 2760）
 */
export const ESCAPE_TRACK_VH = 2760;
const { at, range, cue } = timeline(ESCAPE_TRACK_VH);

/** 工廠大火（7）的輪播 fps，格之間硬切（設計師回饋 1217：最後的火燒小房子不用改） */
const LOOP_FPS = 6;
/**
 * 火燒工廠（1）、水簾洞（2）的輪播：幻燈片淡入淡出（設計師回饋 1217「原本的切換太快速」）。
 * 每張完整停 holdMs，再花 fadeMs 淡到下一張，一輪三張約 3 秒（原本 6 fps 硬切，一輪 0.5 秒）。調快慢改這兩個數字
 */
const LOOP_XF = { holdMs: 600, fadeMs: 400 };

/**
 * 設計師回饋（FEEDBACK_1 超哥-2）：圖片全部用淡入淡出切換。
 * 段落之間交叉淡化 60vh；同一段「播一次」的逐格交叉淡化 24vh（以格與格的交界為中心，各 12vh）
 */
const FRAME_XF = 24;

// ── 段落位置（vh）──
/** 1 火燒：舞台貼頂後原地淡入（設計師回饋：引言原地淡出後，第一張插畫原地淡入） */
const FIRE_IN: [number, number] = [0, 60];
/** 1 火燒 → 2 水簾洞（交叉淡化） */
const STAIR_IN: [number, number] = [170, 230];
/** 樓梯長圖由上往下看 */
const STAIR_PAN: [number, number] = [260, 520];
/** 3 腳踩水：淡入後綁捲動播一次 */
const FEET_IN: [number, number] = [500, 540];
const FEET_PLAY: [number, number] = [540, 700];
/**
 * 3 → 4：樓梯＋腳先淡到黑，走廊再淡入（設計師回饋：前面背景還沒淡出、下一張就疊上來）。
 * 樓梯是滿高的長圖、走廊只有 550 高，交叉淡化時樓梯會從走廊上下露出來，淡入完成那一刻再硬切消失
 */
const STAIR_OUT: [number, number] = [720, 760];
/**
 * 淡到黑的方式（設計師回饋 1223 #30「走路的腳會變得有透明度，但應該要是實心（消失時比照逃跑的處理方式變暗）」，
 * Figma 便條「滾動消失時會這樣／比照逃跑變黑」）：疊在一起的圖（樓梯＋腳、暗燈關門＋效果框）各自降透明度時，
 * 下層會從上層透出來——腳變半透明、看得到底下的水；效果框的暗角變淡、暗燈關門的方框透出來。
 * 改成底下的圖都不動，上面疊一層滿版黑幕 0 → 1（＝整組一起變暗，同逃跑 6-3 在黑底上透明度 100 → 0），
 * 黑幕蓋滿那一刻才把底下的圖收掉；黑幕等下一段蓋上來（或畫面要變白）才收
 */
const DIM_SRC = `${DIR}/black.jpg`;
/** 4 走廊：1217 交件改成單張（設計「不做 3 卡，一張過度」），淡入後停住 */
const WALK_IN: [number, number] = [760, 800];
/** 5 開關門（淡入蓋掉走廊） */
const DOOR_IN: [number, number] = [1020, 1080];
/**
 * 開關門 6 格、每格 60vh：5-1 → 5-2 → 5-3（佔兩格，鋼瓶標示字幕在這裡）→ 5-2 → 5-1（1217 設計稿：後兩卡沿用前面的圖）
 */
const DOOR_PLAY: [number, number] = [1080, 1440];
/** 5' 關門後淡入淡出接暗燈關門（5-4_closedoor），淡入 60vh（使用者 2026-12-17 確認），再淡到黑 */
const CLOSED_IN: [number, number] = [1440, 1500];
const CLOSED_OUT: [number, number] = [1540, 1580];
/**
 * 7 畫面變白、逃跑 6-1 → 6-2 → 6-3，3 張都滿版（1209 交件＋Figma「All_story6-1～3」），每格 100vh；
 * 6-3 播完連同白底淡到黑（RUN_OUT，設計師回饋 1217「逃跑的黑色也要改淡入淡出」；原本硬切）。
 * 設計師回饋（1217）逃跑字幕只放在 6-1：6-1 原本只停約 68vh，字幕來不及讀，序列改成 6-1、6-1、6-2、6-3
 * （同一張圖的交叉淡化看不出來，等於 6-1 多停 100vh），字幕時間不變、剛好在 6-1 → 6-2 交叉淡化前淡完。
 * 設計師回饋（FEEDBACK_1 超哥-3）不用 zoom：6-3 剪影特寫改成交叉淡化接上，不放大
 */
const WHITE: [number, number] = [1780, 1820];
/** 白底淡入完成後，6-1 再淡入 */
const RUN_IN: [number, number] = [1820, 1860];
const RUN_PLAY: [number, number] = [1840, 2240];
/** 逃跑序列：6-1 重複一格（見上） */
const RUN_ORDER = [0, 0, 1, 2];
/** 6-3 淡到黑（40vh，同其他段落淡到黑），淡完剛好接工廠大火淡入 */
const RUN_OUT: [number, number] = [RUN_PLAY[1], RUN_PLAY[1] + 40];
/**
 * 設計師回饋 #135「最後轉場黑色，試試看網頁背景是黑色，圖片直接透明度 100 → 0%」（試做）：
 * 白底在 6-3 開始淡出那一刻切成黑，只有圖的透明度 1 → 0。原本白底跟著圖一起從白漸變到黑，
 * 暗的 6-3（中央亮度約 30）疊在變灰的底上，淡出途中先變亮（約 77）再變黑。
 * 逃跑圖是不透明 JPG、cover 整個舞台，切換那一刻被圖蓋住看不到。要改回「連同白底一起淡到黑」：改成 false
 */
const RUN_OUT_BLACK_UNDER = true;
/** 8 工廠大火：跑道尾端原地淡到黑再鬆開 */
const BURN_IN: [number, number] = [2280, 2340];
const BURN_OUT: [number, number] = [2560, 2620]; // 不能超過 ESCAPE_TRACK_VH − 100

/** 文字 overlay 的進出場（進度 p） */
export const ESCAPE_TEXT = {
  fire: cue(20, 60, 140, 170),
  stair: cue(270, 300, 440, 470),
  acid: cue(560, 590, 690, 720),
  corridor: cue(860, 890, 990, 1020),
  // 鋼瓶標示：跟著 5-3（1200～1320）；關門：5-1 回來到暗燈關門（使用者 2026-12-17 確認）
  labels: cue(1190, 1220, 1300, 1330),
  closeDoor: cue(1380, 1410, 1510, 1540),
  explosion: cue(1610, 1640, 1740, 1770),
  // 設計師回饋（1217）只放在 6-1：在 6-1 → 6-2 的交叉淡化（2028～2052）開始前淡完
  run: cue(1860, 1890, 2000, 2028),
  burn: cue(2360, 2390, BURN_OUT[0], BURN_OUT[1]),
};

export type EscapeCue = keyof typeof ESCAPE_TEXT;
export const ESCAPE_CUES = Object.keys(ESCAPE_TEXT) as EscapeCue[];

export const escapePresence = (c: EscapeCue, p: number) => presenceOf(ESCAPE_TEXT[c], p);

/** 白底段的字用深色 */
export const ESCAPE_DARK_CUES: EscapeCue[] = ['run'];

/** 置中對齊的字幕（PC 分鏡；Pad／Mob 一律靠左） */
export const ESCAPE_CENTER_CUES: EscapeCue[] = ['run'];

/** Mob 垂直置中的字幕（Figma「MOB_story5-6」：黑畫面爆炸，字塊在畫面正中間）；PC／Pad 照下面的位置 */
export const ESCAPE_MIDDLE_CUES: EscapeCue[] = ['explosion'];

export type EscapeLang = 'zh' | 'en';

/** 字幕框：設計畫布 px 的 [左, 上, 寬] */
type CaptionBox = [number, number, number];

/**
 * PC 字幕位置（設計畫布 1280×720），中英文各一套。
 * 設計師回饋 1222 #136「超哥文字位置」：照 Figma「建議調整後」（中英文｜超哥故事）的 PC 欄量的，
 * 樓梯到關門改成靠左一條線（「位置錯誤 要左移」「要上移」）、工廠大火往上移（「目前壓圖太多 要上移」）。
 * 英文字較多，框的位置、寬度和中文不同；寬度決定換行，英文寬度取「換行和稿一樣」的範圍內
 * （走廊、關門的英文稿是照句子手動斷行，PC 照稿斷行，見 ESCAPE_PC_BREAKS_EN；Pad／Mob 自動換行）。
 * 火燒工廠中文、爆炸中文沿用原本的分鏡位置。
 * 逃跑（中英文置中，見 ESCAPE_CENTER_CUES）：設計師回饋 1224「PC版 逃跑文字位置上移」，照 Figma
 * 「消防員殉職-群組編輯1218版」node 5311-453 的 PC（中文）與 PC_4-1（英文）畫格（1280×720，圖滿版）：
 * 中文 26/44 文字框 x 350、y 88、寬 580.5（靠上對齊）；英文 24/36 文字框 y 88、寬 236 置中（x 521）→ 中英文框頂都是 88，
 * 框寬 580 置中（x 350～930），放得下中文最長一行（26px、字距 5%）。字級見 NoTrappedEscape.scss。
 * 逃跑的圖是滿版 cover 舞台，y 88 是量在圖上的位置，所以 PC 的框頂跟著圖縮放（見 ESCAPE_PC_COVER_CUES），
 * 不是設計畫布的百分比。
 */
export const ESCAPE_CAPTION_PC: Record<EscapeLang, Record<EscapeCue, CaptionBox>> = {
  zh: {
    fire: [432, 40, 441],
    stair: [152, 162, 303],
    acid: [152, 281, 303],
    corridor: [152, 174, 303],
    labels: [152, 174, 303],
    closeDoor: [152, 174, 303],
    explosion: [447, 300, 387],
    run: [350, 88, 580],
    burn: [453, 116, 387],
  },
  en: {
    fire: [372, 33, 548],
    stair: [136, 118, 387],
    acid: [136, 328, 376],
    // 走廊、關門照稿手動斷行（ESCAPE_PC_BREAKS_EN），最長一行約 372px，框寬放到 400 留餘裕、不再自動折行
    corridor: [136, 164, 400],
    labels: [136, 163, 444],
    closeDoor: [136, 163, 400],
    explosion: [373, 280, 540],
    run: [350, 88, 580],
    burn: [403, 78, 490],
  },
};

/**
 * Pad 字幕位置（設計畫布 768×1024），中英文共用（Figma 只有英文的 pad_內文圖）。
 * 水簾洞、腳踩水、爆炸照稿；火燒工廠、走廊、鋼瓶標示、關門、工廠大火字底靠插畫（見 PAD_ANCHOR），
 * 逃跑（上方置中）照 1224 Figma「消防員殉職-群組編輯1218版」node 5311-453 的兩張 PAD_story6-1：
 * 中文 26/44 文字框 x 94、y 101、寬 580.5；英文 24/36 文字框 y 101、寬 236 置中 → 中英共用框頂 101，框寬 580 置中（x 94～674）
 */
export const ESCAPE_CAPTION_PAD: Partial<Record<EscapeCue, CaptionBox>> = {
  stair: [74, 182, 368],
  acid: [136, 170, 486],
  explosion: [164, 409, 440],
  run: [94, 101, 580],
};

/**
 * PC 框頂跟著滿版的圖縮放的字幕（設計師回饋 1224「PC版 逃跑文字位置上移」）。
 * 逃跑 6-1 是 cover: 'stage'（圖蓋滿舞台、置中裁切），但字幕 overlay 是 contain 進舞台、最大 1 倍的設計畫布：
 * 舞台比 1280×720 大時（例：設計師的 1800×1007 截圖，圖放大 1.4 倍、畫布仍 1280×720 置中），
 * 照畫布百分比放的字會比圖上的位置低很多（截圖裡第一行中心在畫面 24%，稿是 15%）。
 * 所以框頂改成「圖上的 y」換算到舞台：舞台 y ＝ 舞台高/2 ＋ (y − 360) × 圖的縮放，圖的縮放 ＝ max(舞台寬/1280, 舞台高/720)，
 * 再減掉 overlay 的頂（overlay 在舞台裡垂直置中，所以舞台中線 ＝ overlay 的 50cqh）。
 * 舞台寬用 100vw（舞台滿版，只差捲軸約 15px，縮放誤差約 1%、框頂差 3px 內）、舞台高 100lvh（同 PaperStage）。
 * 框頂最高到舞台頂往下 ESCAPE_PC_COVER_MIN_TOP，不鑽進 header。水平仍照設計畫布（圖與畫布都水平置中，中線一致）
 */
export const ESCAPE_PC_COVER_CUES: EscapeCue[] = ['run'];

/** PC 跟著圖縮放的字幕，框頂離舞台頂至少這麼多（px）：header 高 60，留 8 */
export const ESCAPE_PC_COVER_MIN_TOP = 68;

/** 圖上的設計 y（1280×720）→ PC overlay 的 top（CSS），見 ESCAPE_PC_COVER_CUES */
export const escapePcCoverTop = (y: number) => {
  const { w: W, h: H } = SPEC.pc.design;
  return `calc(50cqh + max(${ESCAPE_PC_COVER_MIN_TOP}px - 50lvh, (${y} - ${H / 2}) * max(100vw / ${W}, 100lvh / ${H})))`;
};

interface PadAnchor {
  /** 插畫元素 id（取 escapeScene 的格子）：字幕底 ＝ 插畫格頂 − ESCAPE_PAD_GAP，左緣、寬度預設同插畫格 */
  el: string;
  /** 字框 [左, 寬]（設計 px）；省略 ＝ 同插畫格 */
  span?: [number, number];
}

/**
 * Pad 字底靠插畫的段落（設計師回饋 1222「文字的位置不是算 absolute top，而是根據中間插畫往上推算」，
 * 使用者決定只改 Pad）：字幕底部貼在插畫格頂端（PAD_ILLUSTRATION_TOP）往上 ESCAPE_PAD_GAP ＝ 333，字多就往上長。
 * - 走廊、鋼瓶標示、關門沒有稿：寬度同插畫格、左緣對齊（照 Pad 水簾洞稿：文字框 x 74、寬 620；使用者 1222 決定）
 * - 火燒工廠：水平照稿 x 164、寬 440（英文 4 行 173～333，跟稿一樣）
 * - 工廠大火：水平照 Figma Pad 中文稿（定版1106 (CH) pad_story）字從 x 185 起；寬 390 讓中文 18px／字距 0.1em
 *   一行剛好 19 字（376.2～396），斷在「玻璃」後，跟稿一樣
 */
const PAD_ANCHOR: Partial<Record<EscapeCue, PadAnchor>> = {
  fire: { el: 'fire', span: [164, 440] },
  corridor: { el: 'walk' },
  labels: { el: 'door' },
  closeDoor: { el: 'closed' },
  burn: { el: 'burn', span: [185, 390] },
};

/**
 * 字幕底 → 插畫格頂的間距（Pad 設計畫布 px，跟著畫布縮放）。照 Figma Pad 的自動排版（字幕 → 40 → 插畫）。
 * 照稿的水簾洞（字底約 342 → 露出段頂 373，約 31）、腳踩水（字底約 330 → 框頂 373，約 43）維持稿的位置
 */
export const ESCAPE_PAD_GAP = 40;

/** 錨定的字幕最高到這裡（畫布高的比例，同 CSS 預設 top 6%）：字太多時從這裡往下排，不跑出畫面頂、不鑽進 header */
export const ESCAPE_CAPTION_MIN_TOP = 0.06;

/**
 * Mob 字幕依插畫定位（設計師回饋 1223 #136 Mob「走路（要靠下）、探勘（要靠下）、逃跑（某些尺寸載具會壓圖）、
 * 火燒小屋（要靠近小屋上方）」）。Mob 沒有這幾段的稿，位置從素材量：
 * - 探勘（腳踩水 acid）、走路（走廊 corridor）：人物下方是空的暗色地面／水面，字頂 ＝ 人物底 ＋ ESCAPE_MOB_GAP，往下排
 * - 火燒小屋（工廠大火 burn）：字底 ＝ 火焰頂 − ESCAPE_MOB_GAP，字多往上長（--anchored）
 * - 逃跑（run）：字底固定在 Figma MOB 6-1 的位置（框頂 50 ＋ 兩行 24/40 ＝ 130），往上長
 * Mob 是滿版 cover，CSS 的 % 是看得到的那塊（overlay），手機高矮不同時跟插畫不同步（字壓圖、離圖太遠），
 * 所以用設計畫布 y 換算成 overlay 座標（見 escapeMobDesignTop）。
 */
type MobAnchor = { top: number } | { bottom: number; minTop: number };

/** Mob 字幕和人物／火焰的間距（設計畫布 px，跟著畫布縮放）。Pad 用 40，Mob 畫面矮、字要留在網址列以上，取 24 */
export const ESCAPE_MOB_GAP = 24;
/** 逃跑字幕的最小 top（overlay 高的比例）：LINE 內建瀏覽器這種矮畫面字頂約 3%，6% 會把字推回煙霧裡 */
export const ESCAPE_MOB_RUN_MIN_TOP = 0.02;
/** story3-2 鞋底最低在素材第 818 列（2x）→ 設計 y 409（腳踩水 3 張裡最低的） */
const MOB_FOOT_BOTTOM = 409;
/** story4-1 消防員腳底約在素材第 1040 列（2x）→ 設計 y 520 */
const MOB_WALK_FEET = 520;
/** 工廠大火火焰頂在插畫格內的位置：story7-3（3 張裡最高）第 152 列（2x）→ 76 */
const MOB_BURN_FLAME = 76;
/** Figma MOB 6-1 逃跑字框底（框頂 50 ＋ 兩行 40） */
const MOB_RUN_BOTTOM = 130;

let mobAnchors: Partial<Record<EscapeCue, MobAnchor>> | undefined;
function mobAnchor(c: EscapeCue): MobAnchor | undefined {
  mobAnchors ??= {
    acid: { top: MOB_FOOT_BOTTOM + ESCAPE_MOB_GAP },
    corridor: { top: MOB_WALK_FEET + ESCAPE_MOB_GAP },
    burn: {
      bottom: escapeIllustrationRect('mob', 'burn').top + MOB_BURN_FLAME - ESCAPE_MOB_GAP,
      minTop: ESCAPE_CAPTION_MIN_TOP,
    },
    run: { bottom: MOB_RUN_BOTTOM, minTop: ESCAPE_MOB_RUN_MIN_TOP },
  };
  return mobAnchors[c];
}

/**
 * Mob 設計畫布 y → overlay y（px）。overlay ＝ 舞台上看得到的設計畫布，設計畫布垂直置中：
 * y′ ＝ overlay 高/2 ＋ (y − 368) × 縮放，縮放 ＝ max(overlay 寬/414, overlay 高/736)
 * （cover 時 overlay 就是舞台，取蓋滿的那個比值；smart 退回 contain 時 overlay 就是設計畫布，兩個比值相等）。
 * 給測試對照 fitTransform；CSS 版見 escapeMobDesignTop
 */
export function escapeMobOverlayY(y: number, w: number, h: number) {
  const { w: W, h: H } = SPEC.mob.design;
  return h / 2 + (y - H / 2) * Math.max(w / W, h / H);
}

const mobScaleCss = () => `max(100cqw / ${SPEC.mob.design.w}, 100cqh / ${SPEC.mob.design.h})`;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** escapeMobOverlayY 的 CSS 版（overlay 是 size container），當 top 用 */
export const escapeMobDesignTop = (y: number) =>
  `calc(50cqh + (${round2(y)} - ${SPEC.mob.design.h / 2}) * ${mobScaleCss()})`;

/** 同上，換成離 overlay 底的距離，當 bottom 用 */
export const escapeMobDesignBottom = (y: number) =>
  `calc(50cqh - (${round2(y)} - ${SPEC.mob.design.h / 2}) * ${mobScaleCss()})`;

/** 字底靠插畫、往上長的字幕（元件加 --anchored）：Pad 見 PAD_ANCHOR，Mob 見 mobAnchor */
export const escapeCaptionAnchored = (d: EscapeDevice, c: EscapeCue) =>
  d === 'pad' ? c in PAD_ANCHOR : d === 'mob' ? 'bottom' in (mobAnchor(c) ?? {}) : false;

/** Mob 字頂靠人物、往下排的字幕（探勘、走路；元件加 --below）：矮畫面時 CSS 把它往上收，不超出畫面底 */
export const escapeCaptionBelow = (d: EscapeDevice, c: EscapeCue) => d === 'mob' && 'top' in (mobAnchor(c) ?? {});

/**
 * 字幕框換成設計畫布的百分比（overlay 就是看得到的設計畫布）。
 * PC 與 Pad 照稿的段落給 left／top／width（PC 逃跑的 top 跟著滿版的圖縮放，見 ESCAPE_PC_COVER_CUES）；Pad 字底靠插畫的段落（PAD_ANCHOR）給 left／width ＋ top（最小值）＋ bottom，
 * 元件加 --anchored（flex 靠底）；Mob 依插畫定位的段落（mobAnchor）給 top 或 top（最小值）＋ bottom，
 * 其他 Mob 段落回 undefined，用 CSS 預設
 */
export function escapeCaptionBox(
  d: EscapeDevice,
  lang: EscapeLang,
  c: EscapeCue,
): { left?: string; top: string; width?: string; bottom?: string } | undefined {
  const { w: W, h: H } = SPEC[d].design;
  if (d === 'mob') {
    const a = mobAnchor(c);
    if (!a) return undefined;
    return 'top' in a
      ? { top: escapeMobDesignTop(a.top) }
      : { top: `${a.minTop * 100}%`, bottom: escapeMobDesignBottom(a.bottom) };
  }
  if (escapeCaptionAnchored(d, c)) {
    const anchor = PAD_ANCHOR[c]!;
    const cell = escapeIllustrationRect(d, anchor.el);
    const [left, width] = anchor.span ?? [cell.left, cell.width];
    const bottom = cell.top - ESCAPE_PAD_GAP;
    return {
      left: `${(left / W) * 100}%`,
      top: `${ESCAPE_CAPTION_MIN_TOP * 100}%`,
      width: `${(width / W) * 100}%`,
      bottom: `${((H - bottom) / H) * 100}%`,
    };
  }
  const box = d === 'pc' ? ESCAPE_CAPTION_PC[lang][c] : d === 'pad' ? ESCAPE_CAPTION_PAD[c] : undefined;
  if (!box) return undefined;
  const [x, y, w] = box;
  const top = d === 'pc' && ESCAPE_PC_COVER_CUES.includes(c) ? escapePcCoverTop(y) : `${(y / H) * 100}%`;
  return { left: `${(x / W) * 100}%`, top, width: `${(w / W) * 100}%` };
}

type IllustrationRect = { left: number; top: number; width: number };
const illustrationRects = new Map<string, IllustrationRect>();

/** 插畫格的左、上、寬（設計畫布 px），跟 paper-scroll cellRect 同算法；取第一個關鍵幀（這幾張不移動） */
function escapeIllustrationRect(d: EscapeDevice, id: string): IllustrationRect {
  const key = `${d}:${id}`;
  let rect = illustrationRects.get(key);
  if (rect === undefined) {
    const el = escapeScene(d).elements.find((e) => e.id === id)!;
    const k = el.keyframes[0]!;
    const { w: W, h: H } = SPEC[d].design;
    const scale = k.scale ?? 1;
    const [ax, ay] = el.sprite.anchor ?? [1, 1];
    const width = el.sprite.cellW * scale;
    rect = {
      left: (k.x ?? 0) * W - ax * width,
      top: (k.y ?? 0) * H - ay * el.sprite.cellH * scale,
      width,
    };
    illustrationRects.set(key, rect);
  }
  return rect;
}

/**
 * PC 英文照稿手動斷行（一句一行）：在這些字之後換行（使用者決定 1222：只有 PC，Pad／Mob 與中文維持自動換行）。
 * 文案仍只有 locales 一份，這裡只記斷點；框寬（ESCAPE_CAPTION_PC.en）要容得下最長一行，不再自動折行
 */
const ESCAPE_PC_BREAKS_EN: Partial<Record<EscapeCue, string[]>> = {
  corridor: ['building,', 'way.'],
  closeDoor: ['colleague', 'here.'],
};

/** 字幕文字：PC 英文有斷點的段落把斷點後的空格換成 \n（元件用 white-space: pre-line 呈現），其他原樣回傳 */
export function escapeCaptionText(d: EscapeDevice, lang: EscapeLang, c: EscapeCue, text: string) {
  const breaks = d === 'pc' && lang === 'en' ? ESCAPE_PC_BREAKS_EN[c] : undefined;
  return breaks ? breaks.reduce((t, w) => t.replace(`${w} `, `${w}\n`), text) : text;
}

// ── 素材 ──

interface Cell {
  w: number;
  h: number;
}

interface DeviceSpec {
  design: Cell;
  maxScale?: number;
  /**
   * 滿版、無邊框（設計師回饋 1217 Mob「都是滿版、無邊框」）：設計畫布 cover 整個舞台（smart，橫拿手機裁太多才退回 contain），
   * 不套邊緣遮罩、樓梯不疊上下緣漸層
   */
  fullBleed?: boolean;
  /** 一般插畫格（火、腳、走廊、門、逃跑 6-1～2、大火）。樓梯同寬，不另外放大（設計師回饋：腳接走廊時走廊看起來變小） */
  fire: Cell;
  /**
   * 插畫格頂（設計畫布 px）：火、腳、效果框、走廊、門、暗燈關門、工廠大火的格頂都對齊這裡，樓梯露出段也從這裡開始。
   * 省略 = 火燒工廠、工廠大火中心在畫布高 0.56（字幕在上方，圖稍微往下），其他置中
   */
  illustrationTop?: number;
  stair: Cell;
  /** 腳、走廊、門（含暗燈關門） */
  scene: Cell;
  /**
   * 樓梯只露出設計畫布上這麼高的一段（設計畫布 px，見 ElementConfig.designFade.window），
   * 有 illustrationTop 時從格頂開始、否則置中；省略 = 整張畫布（PC 露出整張畫布 720，Mob 滿版）
   */
  stairWindow?: number;
  /**
   * 腳踩水段的效果框（1209 交件 story_frame）：黑色顆粒暗角、中間透明，跟腳同尺寸疊在上面，框外塗黑，
   * 蓋掉樓梯長圖從框上下露出來的部分。Mob 樓梯與腳都滿版，沒有框
   */
  frame?: Cell;
  /** 逃跑 6-1～6-3：滿版（cover: 'stage'），只取比例與解析度 */
  run: Cell;
  burn: Cell;
}

/**
 * Pad 插畫格頂（設計畫布 768×1024 px）。使用者 1223 決定：照 Figma Pad 稿，「字幕 → 40 → 620×478 插畫」整塊垂直置中，
 * 英文 4 行稿的插畫格頂都在 373（中心約 0.598，「中間偏下」）；水簾洞稿約 363，也統一用 373。
 * 所有 Pad 插畫格、效果框、樓梯露出段、錨定字幕（字底 ＝ 373 − ESCAPE_PAD_GAP）都由這個值推算
 */
export const PAD_ILLUSTRATION_TOP = 373;
/** Pad 插畫格 */
const PAD_CELL: Cell = { w: 620, h: 478 };
/**
 * Pad 樓梯露出段高 ＝ 插畫格（使用者 1223 決定；設計師回饋 1217「高度要和其他步驟一樣」，Figma Pad 水簾洞也是 620×478）。
 * 1217～1222 照 PC 的 720/550 開到 626，比其他步驟高一截
 */
const PAD_STAIR_WINDOW = PAD_CELL.h;
/**
 * 腳踩水時效果框裡只留平的水面（設計師回饋 1222 Pad「調整位置不要露出梯子，水可以多一點」；
 * 1223 #30「滴水長圖依然會露出背景」＋ #134「水簾洞 PC/PAD 定位不要看到背景樓梯和水反光」）：
 * 長圖往下看到底時，水面上的反光帶（樓梯腳下那段亮的水紋）的底要在效果框上緣以上 STAIR_CLEAR_GAP（框外塗黑）。
 * 長圖高 ＝ 長圖底（露出段底；PC 是設計畫布底）− 框上緣 ＋ 反光帶底 ＋ STAIR_CLEAR_GAP
 */
const STAIR_CLEAR_GAP = 10;
/** 長圖的反光帶底（1x 格內 px）：PC 素材 1620×3200 第 1700 列（水面 1510）；Pad 1240×2600 第 1370 列（水面 1213） */
const PC_STAIR_REFLECTION_END = (1700 / 3200) * 1600;
const PAD_STAIR_REFLECTION_END = (1370 / 2600) * 1300;
/** 長圖高度（見 STAIR_CLEAR_GAP） */
const stairClearH = (bottom: number, frameTop: number, reflectionEnd: number) =>
  Math.round(bottom - frameTop + reflectionEnd + STAIR_CLEAR_GAP);
/** PC 效果框上緣（設計畫布 720 高、框 550 高置中） */
const PC_FRAME_TOP = (720 - 550) / 2;
/** Pad 樓梯露出段底、效果框上緣（設計畫布 px） */
const PAD_STAIR_BOTTOM = PAD_ILLUSTRATION_TOP + PAD_STAIR_WINDOW;
const PAD_FRAME_TOP = PAD_ILLUSTRATION_TOP;

const SPEC: Record<EscapeDevice, DeviceSpec> = {
  // 「1920 尺寸插畫文字位置不變也不放大，螢幕自己將黑背景左右延伸」
  pc: {
    design: { w: 1280, h: 720 },
    maxScale: 1,
    fire: { w: 810, h: 550 },
    // 長圖取素材（1620×3200 → 1x 810×1600）最上面 h 高，由上往下看到底（底對齊畫布底 720）。
    // h ＝ 720 − 85 ＋ 850 ＋ 10 ＝ 1495（原本 1337，到底時框上緣對到樓梯腳、反光帶在框裡）；
    // 框下緣對到素材約第 1410 列，還在底部暗角（約 1441）之前
    stair: { w: 810, h: stairClearH(720, PC_FRAME_TOP, PC_STAIR_REFLECTION_END) },
    scene: { w: 810, h: 550 },
    frame: { w: 810, h: 550 },
    run: { w: 1920, h: 1080 },
    burn: { w: 810, h: 550 },
  },
  pad: {
    design: { w: 768, h: 1024 },
    fire: PAD_CELL,
    illustrationTop: PAD_ILLUSTRATION_TOP,
    // 長圖只取素材（1240×2600 → 1x 620×1300）最上面 h 高，在 stairWindow 裡由上往下看到底（底對齊露出段的底）。
    // 露出段和框都從 PAD_ILLUSTRATION_TOP 開始、同高（478），h ＝ 478 ＋ 685 ＋ 10 ＝ 1173
    // （1222 是「水面以上 30px」的 1118，反光帶還在框裡）；框下緣對到素材約第 1173 列，還在底部暗角（約 1213）之前
    stair: { w: PAD_CELL.w, h: stairClearH(PAD_STAIR_BOTTOM, PAD_FRAME_TOP, PAD_STAIR_REFLECTION_END) },
    stairWindow: PAD_STAIR_WINDOW,
    scene: PAD_CELL,
    frame: PAD_CELL,
    run: { w: 768, h: 1024 },
    burn: PAD_CELL,
  },
  mob: {
    design: { w: 414, h: 736 },
    fullBleed: true,
    fire: { w: 414, h: 478 },
    stair: { w: 414, h: 1305 },
    scene: { w: 414, h: 736 },
    run: { w: 414, h: 736 },
    burn: { w: 414, h: 500 },
  },
};

/** story{n}-{i}_{name}_{device}.{ext} */
function files(n: number, name: string, count: number, d: EscapeDevice, ext: string) {
  return Array.from({ length: count }, (_, k) => `${DIR}/story${n}-${k + 1}_${name}_${d}.${ext}`);
}

/** 依索引重排播放順序（交件檔名順序和實際動作不一致時用） */
const reorder = <T>(list: T[], order: number[]): T[] => order.map((i) => list[i]!);

function sprite(key: string, srcs: string[], cell: Cell, anchor: [number, number] = [0.5, 0.5]): SpriteConfig {
  return { src: `${DIR}#${key}`, srcs, frames: srcs.length, cellW: cell.w, cellH: cell.h, anchor };
}

/** 依 p 合併關鍵幀（同 p 的屬性合在一起）並排序 */
function keys(...lists: Keyframe[][]): Keyframe[] {
  const out: Keyframe[] = [];
  for (const k of lists.flat()) {
    const same = out.find((x) => x.p === k.p);
    if (same) Object.assign(same, k);
    else out.push({ ...k });
  }
  return out.sort((a, b) => a.p - b.p);
}

/** 透明度：淡入區間（或 cut = 硬切）→ 淡出區間（或 hide = 硬切消失） */
function opacity(o: { fadeIn?: [number, number]; cutIn?: number; fadeOut?: [number, number]; hideAt?: number }) {
  const k: Keyframe[] = [];
  if (o.fadeIn) k.push({ p: 0, opacity: 0 }, { p: at(o.fadeIn[0]), opacity: 0 }, { p: at(o.fadeIn[1]), opacity: 1, ease: 'inOut' });
  else if (o.cutIn !== undefined) k.push({ p: 0, opacity: 0 }, { p: at(o.cutIn) - EPS, opacity: 0 }, { p: at(o.cutIn), opacity: 1 });
  else k.push({ p: 0, opacity: 1 });
  if (o.fadeOut) k.push({ p: at(o.fadeOut[0]), opacity: 1 }, { p: at(o.fadeOut[1]), opacity: 0, ease: 'inOut' });
  else if (o.hideAt !== undefined) k.push({ p: at(o.hideAt) - EPS, opacity: 1 }, { p: at(o.hideAt), opacity: 0 });
  return k;
}

/**
 * 黑幕（見 DIM_SRC）：滿版的黑圖，fadeIn 區間淡入，到 hideAt 才收（收之前要有別的東西蓋上來，或底下本來就是黑的）。
 * cover: 'stage' 蓋住整個舞台，三載具同一套
 */
function dim(id: string, fadeIn: [number, number], hideAt: number, layer: number): ElementConfig {
  return {
    id,
    cover: 'stage',
    sprite: sprite(id, [DIM_SRC], { w: 16, h: 16 }),
    frameMode: 'hold',
    holdFrame: 0,
    keyframes: keys([{ p: 0, x: 0.5, y: 0.5, layer }], opacity({ fadeIn, hideAt })),
  };
}

export function escapeScene(d: EscapeDevice): SceneConfig {
  const s = SPEC[d];
  const H = s.design.h;
  const stairH = s.stair.h;
  const top = s.illustrationTop;
  /** 插畫格中心 y（畫布高的比例）：有 illustrationTop 時格頂對齊它，否則用 fallback */
  const cellY = (cell: Cell, fallback: number) => (top === undefined ? fallback : (top + cell.h / 2) / H);
  /** 樓梯露出的一段 [上, 下]（設計畫布高的比例）：從 illustrationTop 開始（省略則置中）；沒設 stairWindow = 整張畫布 */
  const stairWinTop = s.stairWindow ? (top ?? (H - s.stairWindow) / 2) : 0;
  const stairWin: [number, number] = s.stairWindow ? [stairWinTop / H, (stairWinTop + s.stairWindow) / H] : [0, 1];
  /** 樓梯靠上對齊露出段的頂 → 底對齊露出段的底（長圖比露出段矮就不動） */
  const stairStartY = stairWin[0];
  const stairEndY = Math.min(stairStartY, stairWin[1] - stairH / H);
  /** 邊緣遮罩；滿版的載具不套 */
  const edge = s.fullBleed ? {} : { edgeMask: ESCAPE_EDGE };
  /**
   * 火燒工廠：滿版時寬度已貼齊、高度只有畫布的 2/3，只留上下淡出、左右不淡（使用者 2026-12-17 確認）。
   * Mob 圖檔（含 1217 交件）上下各有 96px 黑邊，黑邊與內容交界有一條亮度 10～12 的橫帶，在黑底上看得到兩條線：
   * 用 inset 把淡出帶從內容的邊開始算（PC／Pad 的圖沒有這圈黑邊）
   */
  const fireEdge = s.fullBleed
    ? { edgeMask: { ...ESCAPE_EDGE, left: 0, right: 0, inset: { top: 96 / 956, bottom: 96 / 956 } } }
    : edge;
  /** 走廊、門、暗燈關門：PC／Pad 疊在效果框底下，框已有暗角，不再套邊緣遮罩 */
  const framedEdge = s.frame ? {} : edge;

  const elements: ElementConfig[] = [
    // 1 火燒工廠：輪播；字幕在上方，圖稍微往下
    {
      id: 'fire',
      ...fireEdge,
      // 第一段標 priority：這 3 張到了就開始畫，後面段落背景繼續載、載到才補上（不然要等 23 張全部載完）
      sprite: { ...sprite('fire', files(1, 'loop', 3, d, 'jpg'), s.fire), priority: true },
      frameMode: 'time',
      timeCrossfade: LOOP_XF,
      keyframes: keys(
        [{ p: 0, x: 0.5, y: cellY(s.fire, 0.56), layer: 1 }],
        opacity({ fadeIn: FIRE_IN, hideAt: STAIR_IN[1] }),
      ),
    },
    // 2 水簾洞：輪播＋長圖往下看。
    // 長圖比設計畫布高，舞台比設計比例高時上下會被畫布裁出硬邊：上下緣淡入底色，跟左右的暗角一樣揉邊（設計師回饋）
    {
      id: 'stair',
      ...(s.fullBleed ? {} : { designFade: s.stairWindow ? { ...STAIR_DESIGN_FADE, window: stairWin } : STAIR_DESIGN_FADE }),
      sprite: sprite('stair', files(2, 'stairbackground', 3, d, 'jpg'), s.stair, [0.5, 0]),
      frameMode: 'time',
      timeCrossfade: LOOP_XF,
      keyframes: keys(
        [{ p: 0, x: 0.5, y: stairStartY, layer: 2 }],
        [{ p: at(STAIR_PAN[0]), y: stairStartY }, { p: at(STAIR_PAN[1]), y: stairEndY, ease: 'inOut' }],
        opacity({ fadeIn: STAIR_IN, hideAt: STAIR_OUT[1] }),
      ),
    },
    // 3 腳踩水：PNG 疊在樓梯底上，捲動播一次（逐格交叉淡化），走廊淡入蓋滿後連底圖一起消失。
    // 1217 曾改成依時間輪播，設計師回饋（1218）不要循環，改回捲動淡入淡出換圖。
    // 1217 交件已照播放順序命名（3-1 抬腳 → 3-2 踩下 → 3-3 離開），不再重排（舊交件見 FEEDBACK_1 超哥-5）
    {
      id: 'feet',
      ...edge,
      sprite: sprite('feet', files(3, 'foot', 3, d, 'png'), s.scene),
      frameMode: 'scroll',
      range: range(...FEET_PLAY),
      crossfade: at(FRAME_XF),
      loop: 'clamp',
      maxStepPerTick: 0,
      keyframes: keys(
        [{ p: 0, x: 0.5, y: cellY(s.scene, 0.5), layer: 3 }],
        opacity({ fadeIn: FEET_IN, hideAt: STAIR_OUT[1] }),
      ),
    },
    // 3″ 樓梯＋腳淡到黑：疊在兩張上面的黑幕 0 → 1，蓋滿才收掉樓梯和腳（見 DIM_SRC）；在效果框底下（框不暗），
    // 壓在走廊底下、等走廊完全淡入才收
    dim('stairDim', STAIR_OUT, WALK_IN[1], 3.5),
    // 3' 效果框（PC／Pad）：腳踩水淡入，一路留著蓋過走廊、開關門，跟暗燈關門一起淡到黑（closedDim）；框外塗黑。
    // 設計師回饋（1217）「只有 PAD PC 有邊框（從走路開始出現到關門）」：原本只跟著腳，現在疊在走廊、門之上（layer 5.8 < 逃跑 6）
    ...(s.frame
      ? [
          {
            id: 'frame',
            matte: true,
            sprite: sprite('frame', [`${DIR}/frame_${d}.png`], s.frame),
            frameMode: 'hold',
            holdFrame: 0,
            keyframes: keys([{ p: 0, x: 0.5, y: cellY(s.frame!, 0.5), layer: 5.8 }], opacity({ fadeIn: FEET_IN, hideAt: CLOSED_OUT[1] })),
          } satisfies ElementConfig,
        ]
      : []),
    // 4 走廊：單張（1217 定稿已沒有硬邊黑帶，遮罩不用內縮）
    {
      id: 'walk',
      ...framedEdge,
      sprite: sprite('walk', files(4, 'walk', 1, d, 'jpg'), s.scene),
      frameMode: 'hold',
      holdFrame: 0,
      keyframes: keys([{ p: 0, x: 0.5, y: cellY(s.scene, 0.5), layer: 4 }], opacity({ fadeIn: WALK_IN, hideAt: DOOR_IN[1] })),
    },
    // 5 開關門：5-1 → 5-2 → 5-3 → 5-3 → 5-2 → 5-1（5-3 重複一格＝停兩格；同一張圖之間的交叉淡化看不出來）
    {
      id: 'door',
      ...framedEdge,
      sprite: sprite('door', reorder(files(5, 'opendoor', 3, d, 'jpg'), [0, 1, 2, 2, 1, 0]), s.scene),
      frameMode: 'scroll',
      range: range(...DOOR_PLAY),
      crossfade: at(FRAME_XF),
      loop: 'clamp',
      maxStepPerTick: 0,
      keyframes: keys([{ p: 0, x: 0.5, y: cellY(s.scene, 0.5), layer: 5 }], opacity({ fadeIn: DOOR_IN, hideAt: CLOSED_IN[1] })),
    },
    // 5' 暗燈關門：疊在 5-1 上淡入，停一下再淡到黑（closedDim）
    {
      id: 'closed',
      ...framedEdge,
      sprite: sprite('closed', [`${DIR}/story5-4_closedoor_${d}.jpg`], s.scene),
      frameMode: 'hold',
      holdFrame: 0,
      keyframes: keys([{ p: 0, x: 0.5, y: cellY(s.scene, 0.5), layer: 5.5 }], opacity({ fadeIn: CLOSED_IN, hideAt: CLOSED_OUT[1] })),
    },
    // 5″ 暗燈關門＋效果框淡到黑：黑幕疊在框之上、逃跑之下，蓋滿才收掉兩張；黑畫面停到背景要變白才收
    dim('closedDim', CLOSED_OUT, WHITE[0], 5.9),
    // 7 逃跑：白底上 6-1 淡入（停兩格）→ 6-2 → 6-3 交叉淡化，滿版蓋住整個舞台；播完連同白底一起淡到黑
    {
      id: 'run',
      cover: 'stage',
      sprite: sprite('run', reorder(files(6, 'run', 3, d, 'jpg'), RUN_ORDER), s.run),
      frameMode: 'scroll',
      range: range(...RUN_PLAY),
      crossfade: at(FRAME_XF),
      loop: 'clamp',
      maxStepPerTick: 0,
      keyframes: keys([{ p: 0, x: 0.5, y: 0.5, layer: 6 }], opacity({ fadeIn: RUN_IN, fadeOut: RUN_OUT })),
    },
    // 8 工廠大火：輪播
    {
      id: 'burn',
      ...edge,
      sprite: sprite('burn', files(7, 'fireloop', 3, d, 'png'), s.burn),
      frameMode: 'time',
      fps: LOOP_FPS,
      keyframes: keys([{ p: 0, x: 0.5, y: cellY(s.burn, 0.56), layer: 8 }], opacity({ fadeIn: BURN_IN, fadeOut: BURN_OUT })),
    },
  ];

  return {
    design: s.design,
    fit: s.fullBleed ? 'smart' : 'contain',
    maxScale: s.maxScale,
    anchor: { x: 0.5, y: 0.5 },
    background: [
      { p: 0, color: '#000000' },
      { p: at(WHITE[0]), color: '#000000' },
      { p: at(WHITE[1]), color: '#ffffff' },
      ...(RUN_OUT_BLACK_UNDER
        ? [
            { p: at(RUN_OUT[0]) - EPS, color: '#ffffff' },
            { p: at(RUN_OUT[0]), color: '#000000' },
          ]
        : [
            { p: at(RUN_OUT[0]), color: '#ffffff' },
            { p: at(RUN_OUT[1]), color: '#000000' },
          ]),
    ],
    elements,
  };
}
