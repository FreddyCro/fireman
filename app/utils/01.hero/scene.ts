// Hero「消防員之死」分鏡，原為 fire-story POC 的 C 版（paced），設計見 architecture/archive/2026-10-22-fire-story-paced-design.md。
// C1～C3 是整張不透明的插畫，以幻燈片交叉淡化串接（只有 2-1 有 zoom）。
// 1-1～1-3 是直式（跟場景的 smart：手機 cover、平板桌機置中直欄）；
// 2-1（1217 交件 opbg_pic0201）、2-2、3-1～3-6 是 1209 起定稿的橫式圖，和後面的橫式影片 3-6v 一樣 cover: 'stage'（桌機滿版、Pad/Mob 高度頂滿左右裁）；
// Mob 直式舞台只看得到中間，改載置中裁好的直式版（見 wide()、wideVideo()、heroMobCrop()）。
// Figma 只有 1106 版手機直式分鏡，PC／Pad 的橫式構圖沿用 3-6 的規則，待設計確認（temp/1209-asset-swap-plan.md 批次 2）。
// 3-5 → 3-6 淡入、3-6 → 3-6v 硬切（1209 版 3-6 與影片首格構圖相同）、3-6v 綁捲動 scrub、3-6v 播完硬切成全黑（「然而最後…」原地淡入淡出）、再硬切 4-1；
// C4 是動畫師交的影片：捲到觸發點自動原速播放、播完接下一段，由 sequence 控制，影片之間硬切；三載具各一組檔（heroScene(device)）。
// 文字在 Hero.vue 的 DOM overlay，與幻燈片同一條進度軸。設計師回饋（FEEDBACK_1 hero-2）：文字動態只有兩種——
// 向上滾動（HERO_SCROLL：從畫面底下進來、往上滑走）與原地淡入淡出（HERO_TEXT）。
//
// 1217 的 C1～C2 加速、4-3 原速、標題出現時機等決策與改回方式：architecture/2026-12-17-hero-c4-title-timing-design.md
//
// 時間軸一律寫「捲到第幾 vh」（捲動距離 = 跑道 − 一個畫面），再換成引擎用的進度 p。
import { clamp01, EASE } from '../paper-scroll/keyframes';
import { ULTRA_BREAKPOINTS } from '../constants';
import type { Device } from '../get-device';
import type { SequenceState } from '../paper-scroll/sequence';
import type {
  ElementConfig,
  Keyframe,
  PlaybackConfig,
  SceneConfig,
  SequenceConfig,
  SpriteConfig,
} from '../paper-scroll/types';

const DIR = '/img/hero';

/** 首屏的第一張窗戶圖：Hero.vue 用它加 <link rel="preload">，場景也標成 priority，載完就開始畫 */
export const HERO_FIRST_IMAGE = `${DIR}/1-1.jpg`;
const W = 1080;
const H = 1920;
const CENTER: [number, number] = [0.5, 0.5];

/** 捲動位置（vh）→ 進度 p；跑道 HERO_TRACK_VH 由時間軸推出來（見 T3 之後），DIST = 捲動距離 */
const at = (vh: number) => vh / DIST;
const range = (a: number, b: number): [number, number] => [at(a), at(b)];

/**
 * 靜態圖（1-1～3-6）的捲動倍率，以設計稿反推的原始 vh 為 1 倍。圖跟事件文字、面罩字幕一起加快，彼此對位不變。
 * - 設計師回饋（1217）：C1～C2（1-1～2-2）加快 1.5 倍，C3 只往前平移。
 * - 設計師回饋（1222 #124）：再加快到 2 倍，C3（3-1～3-6）也用同一個倍率。
 * 位置照舊寫原始 vh：C1～C2 用 fast()、C3 用 c3() 換成實際位置；3-6v 之後長度不變、只跟著往前移。
 * 調倍率只改這裡，跑道會跟著算（test/hero-scene.spec.ts 檢查沒有空檔、3-6v 之後長度不變）
 */
export const HERO_FAST = 2;
const fast = (vh: number) => vh / HERO_FAST;
/** 設計稿原始（1 倍）的 C3 起點：3-1 開始淡入（C1～C2 原本 0 → 629） */
const C3_FROM = 629;
/** C3 實際起點（取整數）：C1～C2 縮完接著排 */
const C3 = Math.round(fast(C3_FROM));
/** C3 段內的原始位置（vh，以原始 3-1 淡入起點為 0）→ 實際位置 */
const c3 = (vh: number) => C3 + fast(vh);

/** 硬切、隱藏用的極小進度差 */
const EPS = 0.0001;

/**
 * 靜態圖都不透明，fallback 是 jpg（scripts/assets/optimize.mjs 依透明與否輸出；有透明會變 png，要改這裡）。
 * 路徑寫 fallback 檔名，usePaperScene 偵測到支援 webp 時換成 .webp（見 utils/webp.ts）
 */
const image = (name: string, cellW = W, cellH = H, priority = false): SpriteConfig => ({
  src: `${DIR}/${name}.jpg`,
  priority: priority || undefined,
  frames: 1,
  cellW,
  cellH,
  anchor: CENTER,
});
/** mob 裁切版的比例（寬/高），同 scripts/assets/optimize.mjs 的 HERO_MOB */
export const HERO_MOB_CROP_ASPECT = 3 / 4;

/**
 * 要不要載 mob 裁切版：mob 而且舞台夠直（寬/高 ≤ 3:4）。
 * 裁切版只保留橫式圖中間 3:4，舞台比它寬時 cover 會改以寬度撐滿、整個放大，構圖就和整張橫式圖不同；
 * mob 只看寬度（< 768），橫拿的手機（例 667×375）也算 mob，這時載整張。
 * w／h 用視窗大小即可：舞台是 100lvh，比視窗高，只會更直
 */
export const heroMobCrop = (d: Device, w: number, h: number) => d === 'mob' && w / h <= HERO_MOB_CROP_ASPECT;

/**
 * 1209 定稿的橫式背景（交件 3840×2160 @2x，optimize.mjs 縮成 2000 寬）；比例 16:9，格子寫 1920×1080。
 * 直式舞台高度頂滿、只看得到中間約 26%：改載 optimize.mjs DERIVED 置中裁成 3:4 的 <name>_mob（格子 810×1080，
 * 同樣 cover: 'stage'、置中），看到的畫面和整張橫式圖一樣（test/hero-mob-crop.spec.ts 逐像素比對），下載量約剩 4 成
 */
const wide = (name: string, crop: boolean) =>
  crop ? image(`${name}_mob`, 1080 * HERO_MOB_CROP_ASPECT, 1080) : image(name, 1920, 1080);
/**
 * 3-6v 的 mob 裁切版（scripts/assets/video.mjs DERIVED 置中裁出 832×1080，格子同檔案大小）。
 * 比 3:4（810 寬）多一點，是為了寬度與置中位移都是 16 的倍數、壓縮區塊和原檔對齊；
 * 格子比 3:4 寬，所以 heroMobCrop() 成立時看到的範圍一樣落在格子內，和整支橫式影片相同（test/hero-mob-crop.spec.ts）
 */
export const HERO_MOB_VIDEO = { w: 832, h: 1080 };
const video = (name: string, cellW = W, cellH = H): SpriteConfig => ({
  src: `${DIR}/${name}.mp4`,
  kind: 'video',
  frames: 1,
  cellW,
  cellH,
  anchor: CENTER,
});

/** 橫式影片：mobCrop 時載 <name>_mob（見 HERO_MOB_VIDEO） */
const wideVideo = (name: string, crop: boolean) =>
  crop ? video(`${name}_mob`, HERO_MOB_VIDEO.w, HERO_MOB_VIDEO.h) : video(name, 1920, 1080);

/** 以下位置都是 vh */
interface SlideOpts {
  /** 淡入區間；沒有就是一開始就在 */
  fadeIn?: [number, number];
  /** 在這個位置硬切出現（之前隱藏） */
  cutIn?: number;
  /** 一開始隱藏，顯示與否交給 sequence */
  hidden?: boolean;
  /** 下一張完全蓋住後就不畫（opacity 0），省繪製 */
  hideAt?: number;
  /** zoom：[vh, scale] 依序 */
  zoom?: [number, number][];
  layer: number;
  playback?: PlaybackConfig;
  cover?: ElementConfig['cover'];
}

/** 一張滿版的幻燈片：疊在上一張上面淡入，被下一張蓋滿後隱藏 */
function slide(id: string, sprite: SpriteConfig, o: SlideOpts): ElementConfig {
  const kfs: Keyframe[] = [];
  const push = (k: Keyframe) => {
    const same = kfs.find((x) => x.p === k.p);
    if (same) Object.assign(same, k);
    else kfs.push(k);
  };
  if (o.hidden) push({ p: 0, opacity: 0 });
  else if (o.cutIn !== undefined) {
    push({ p: 0, opacity: 0 });
    push({ p: at(o.cutIn) - EPS, opacity: 0 });
    push({ p: at(o.cutIn), opacity: 1 });
  } else if (o.fadeIn) {
    push({ p: at(o.fadeIn[0]), opacity: 0 });
    push({ p: at(o.fadeIn[1]), opacity: 1, ease: 'inOut' });
  } else push({ p: 0, opacity: 1 });
  if (o.hideAt !== undefined) {
    push({ p: at(o.hideAt) - EPS, opacity: 1 });
    push({ p: at(o.hideAt), opacity: 0 });
  }
  for (const [vh, scale] of o.zoom ?? []) push({ p: at(vh), scale, ease: 'inOut' });
  kfs.sort((a, b) => a.p - b.p);
  kfs[0] = { ...kfs[0]!, x: 0.5, y: 0.5, layer: o.layer };
  return { id, sprite, frameMode: 'hold', holdFrame: 0, playback: o.playback, cover: o.cover, keyframes: kfs };
}

/** 3-6v 硬切出現、開始 scrub 的位置：3-6 淡入完成後停留（原始 68vh），C3 原始長 646vh */
const V0 = c3(646);
/** 3-6v 的 scrub 長度：3.6 秒 36 格（10fps），約每 4vh 一格；不跟 HERO_FAST 縮（設計師回饋 1222 #103：海浪已嫌太快） */
const V_LEN = 150;
/**
 * 3-6v 開始下載的位置：2-2 淡入完成後 1vh（2 倍速時 264.5vh，V0 前約 374vh）。影片 6.9MB（mob 裁切版 2.9MB），4G 約 5～6 秒。
 * 下載期間讀者會看完 2-2、3-1～3-6 與面罩字幕，和 1217 版（V0 前 700vh，從 2-2 停留中開始）看的內容相同，只是捲動距離跟著縮短；
 * 不再往前提早：前面的幻燈片才剛載完，不跟它們搶頻寬（test/hero-scene.spec.ts 要求在 2-2 之後）
 */
const VIDEO_LOAD_FROM = fast(527) + 1;
/** 3-6v 到最後一格、硬切成全黑 */
const V1 = V0 + V_LEN;
/** 全黑空檔長度：「然而最後，他沒能再走出來。」在這段原地淡入淡出（設計稿 3-6 → 4-1 之間的黑底格） */
const BLACK_LEN = 140;
/** 黑底結束、硬切 4-1 並觸發播放（3 秒）；C4 的段落都以這裡為起點排 */
const T1 = V1 + BLACK_LEN;
/** 觸發 4-3（3 秒），硬切蓋掉 4-2 loop。區 0 拉到 400vh，參考紐時 6 秒影片配約 360vh */
const T3 = T1 + 400;
/**
 * 4-1 說明文字＋名單開始從畫面底部進場。文字要等 4-1 播完才出現（c4Mid），
 * 4-1 在這之前一定播完：捲得快時被捲動快轉（push），否則文字會晚出現、憑空冒在畫面中間
 */
const ROLL_IN = T1 + 80;
/**
 * 標題段長度（vh），從 T3 算起：停格（第一格）→ 粉末化 scrub → 結尾到跑道結束。
 * 1217 為 160／155／10（共 325）；1218 設計師要整段 450，依原比例分配成 222／214／14。
 * 1223 標題時間保底（見 TITLE_AFTER_C4、HERO_TITLE_DISSOLVE_MIN_S）：捲得快時粉末化會落後捲動位置最多約 1.5 秒，
 * 結尾 14 → 100vh，影片追完前舞台不會馬上被捲走（舞台要再捲 100vh 才完全離開畫面）
 */
const TITLE_HOLD = 222;
const TITLE_SCRUB_LEN = 214;
const TITLE_TAIL = 100;

/**
 * 跑道長度（vh）；捲動距離 = 跑道 − 一個畫面（舞台 100lvh）。由時間軸推出來，調 HERO_FAST 會跟著變。
 * 設計師回饋（1203）刪掉 4-3 後的教訓文字卡，跑道少 200vh；（1217）C1～C2 加快 1.5 倍、標題動態往後挪 100vh，2290 → 2180；
 * （1218）標題段 325 → 450vh，2305；（1222 #124）C1～C3 靜態圖改 2 倍速，2305 → 1878；（1223）標題結尾 14 → 100vh，1878 → 1964
 */
export const HERO_TRACK_VH = T3 + TITLE_HOLD + TITLE_SCRUB_LEN + TITLE_TAIL + 100;
const DIST = HERO_TRACK_VH - 100;
/**
 * 4-3 火真正熄滅的秒數（全長 4.583 秒，三載具相同）。逐格看：4.0 秒只剩殘火、4.083～4.125 秒全黑，
 * 4.167～4.417 秒底部又冒出一小團火往上竄（回光返照，設計師 1222 確認要看得到），4.5 秒剩一個小點、4.542 秒全黑。
 * 播到這裡序列就當 4-3 播完（trigger 的 endAt），標題接著淡入。1217 用整體亮度量成 4.0 秒，那團火太小沒量到、被切掉
 */
const C4_3_FIRE_OUT_S = 4.55;
/**
 * 4-3 回光返照前的起點（秒）：第 96 格（0 起算）。三載具關鍵幀位置不同，seek 過去要從前一個關鍵幀解碼起
 * （pc 3.54、pad 3.83、mob 3.875 秒，最多 11 格）。逐格看（見 C4_3_FIRE_OUT_S）4.0 秒剩殘火、
 * 4.083～4.125 秒全黑、4.167 秒起回光返照——從殘火接過去，不會從大火直接跳到全黑再冒火。用在 C4_3_PUSH_RATE.tail
 */
export const C4_3_FLARE_FROM_S = 4;
/**
 * 4-3 綁捲動推進的距離（vh）。1222 改回 1217 前的綁捲動（push）：捲得比影片快就跟著捲動往前推，捲到終點一定熄滅。
 * push 終點對應的秒數是片長 − 1 格（4.583 − 1/30 ≈ 4.55 秒，scrubTime），剛好是 C4_3_FIRE_OUT_S，回光返照一定播過。
 * 1217 前是 40vh，回光返照（4.167～4.417 秒）只佔約 2vh、一捲就過；拉長到 120vh，回光返照約佔 6.6vh，
 * 推完到粉末化（HERO_TITLE_SCRUB）前還有約 100vh 完整的標題（同 1217 粉末化往後挪 100vh 的用意），跑道不必加長
 */
const C4_3_PUSH_VH = 120;
/**
 * 4-3 綁捲動推進的區間（T3 觸發 → 火熄滅）。1223 起「推」的方式改成加速播（C4_3_PUSH_RATE）：
 * 捲過終點才 seek 一次（還沒到回光返照就 seek 到回光返照前、2 倍播完），等結尾那一格畫出來序列才當 4-3 播完，標題依時間淡入
 */
export const HERO_C4_3_PUSH = range(T3, T3 + C4_3_PUSH_VH);
/**
 * 4-3 加速播（1223 設計師回饋「Pad 跳針」）：4-3 是 24fps、約 12 格一個關鍵幀，原本每幀 seek 到捲動位置，
 * 每次 seek 都要從關鍵幀解碼，畫面卡在舊的一格再跳（Pad 慢捲也只畫出幾格，回光返照常被切掉）。
 * 改成不 seek、依落後秒數調 playbackRate：落後越多越快、最快 4 倍，約 0.5 秒追上；沒落後（停住不捲）就原速。
 * 捲過 push 終點時影片通常還落後一點（中速捲動約 0.5 秒，剛好是回光返照那段）：剩下的 4 倍速 0.35 秒內播得完
 * （剩 ≤ 1.4 秒）就 4 倍速播完。不必重新編碼影片。
 * 1223 第 7 列（#125 回光返照一定要看得到）：落後更多（一撥就越過終點）時不再直接 seek 到結尾，
 * 改 seek 到回光返照前（C4_3_FLARE_FROM_S），從那裡起最快 2 倍播到結尾（回光返照約 0.125 秒、看得出來）；
 * 推進中播到這段也最快 2 倍。代價：快捲時標題晚約 0.3 秒出現（4.0 → 4.55 秒以 2 倍播約 0.275 秒）
 */
const C4_3_PUSH_RATE = { max: 4, catchUpS: 0.5, finishS: 0.35, tail: { fromS: C4_3_FLARE_FROM_S, rate: 2 } };

type TextRange = { in: [number, number]; out: [number, number] };

/** 原地淡入淡出的文字（進度 p） */
export const HERO_TEXT = {
  /** 3-6v 播完後的黑底（設計稿 4-1 黑底格標註「原地淡入淡出」） */
  lastWords: { in: range(V1 + 20, V1 + 45), out: range(V1 + 95, V1 + 120) },
} satisfies Record<string, TextRange>;

export type HeroCue = keyof typeof HERO_TEXT;

/**
 * 向上滾動的文字（設計稿標註「向上滾動」）：區間起點時元素頂端貼齊畫面底、終點時底端離開畫面頂，中間線性跟著捲動。
 * 區間由設計稿各格的文字位置反推（文字欄 414×736，位置以該格幻燈片淡入完成時為準）。
 */
export const HERO_SCROLL = {
  /** 事件文字：1-3 時頂端在 556px（底距 48px）、2-1 時在 45px，2-2 蓋滿前已離開（HERO_FAST 倍速，見 fast()） */
  incident: range(fast(126), fast(455)),
  /** 氧氣面罩字幕：3-1 時頂端在 578px、3-2 在 283px、3-3 在 29px（HERO_FAST 倍速，見 c3()） */
  mask: range(c3(13), c3(309)),
  /** 4-1 說明文字＋27 名＋殉職名單，片尾字幕式一起往上；可見與否另由 c4Mid 決定（4-1 播完才出現後面的文字） */
  roll: range(ROLL_IN, T3),
} satisfies Record<string, [number, number]>;

export type HeroScrollCue = keyof typeof HERO_SCROLL;

/**
 * C4 火球（1116 交件 fireball_{PC,Pad,Mob}，原為一支 9 秒影片，依標示的 loop 點 00:01:07～00:04:12 切成三段）：
 * 4-1 進場（0～1.29 秒）、4-2 loop（1.29～4.5 秒）、4-3 退場（4.5 秒～結束）。
 * Mob 是 9:16 直式，和設計畫布同比例；Pad（1024×1366）、PC（1920×1080 橫式）不跟場景的 smart，蓋滿舞台。
 */
function c4(name: string, d: Device): { sprite: SpriteConfig; cover?: ElementConfig['cover'] } {
  const poster = { src: C4_POSTER, rect: C4_POSTER_RECT[d] };
  if (d === 'pc') return { sprite: { ...video(`${name}_pc`, 1920, 1080), poster }, cover: 'stage' };
  if (d === 'pad') return { sprite: { ...video(`${name}_pad`, 1024, 1366), poster }, cover: 'stage' };
  return { sprite: { ...video(`${name}_mob`), poster } };
}

/**
 * C4 火球影片還沒有第一格（iOS 低耗電擋自動播放、網路慢、離開後暫時釋放）時畫的靜態圖（SpriteConfig.poster）。
 * 沒有 4-x 專用的靜態格，先借導購的 ending/fire-loop.jpg：同一支火球動畫在 loop 起點（1.29 秒，就是 4-2 第一格）的畫面，
 * 黑底、604×812。待設計師出 4-x 各載具的靜態格後換掉（見 architecture/2026-12-23-hero-video-loading-design.md）
 */
export const C4_POSTER = '/img/ending/fire-loop.jpg';
/**
 * fire-loop.jpg 在各載具 4-2 影片格子裡的位置 [x, y, w, h]（格子比例）：對齊兩邊火球亮部（亮度 > 60）的外框中心與大小，
 * 兩者比例一致（mob 1.144、pad 1.004、pc 0.922 倍，寬高差 < 0.1%），量法見 test/hero-scene.spec.ts
 */
export const C4_POSTER_RECT: Record<Device, [number, number, number, number]> = {
  mob: [0.0126, -0.0327, 0.96, 0.7259],
  pad: [0.2017, 0.0611, 0.5919, 0.5965],
  pc: [0.3542, -0.0099, 0.29, 0.6931],
};

/**
 * 4-3 播完（火熄滅）後標題依時間淡入。淡入不看捲動位置：停下來看火熄滅的人，火一熄標題就出現，不會停在全黑畫面；
 * 一直往下捲的人，4-3 被捲動推到 HERO_C4_3_PUSH 終點時熄滅，標題就在那個位置淡入。
 * 1223（Pad 捲太快看不到標題）：淡入 400 → 200ms；holdMs：淡入完成後完整的字至少停 0.5 秒才開始粉末化
 * （捲動早就過了粉末化起點也一樣，停完從第一格開始、以 HERO_TITLE_DISSOLVE_MIN_S 的速度追）
 */
export const TITLE_AFTER_C4 = { delayMs: 0, durationMs: 200, holdMs: 500 };

/**
 * 標題粉末化最快幾秒播完（1223 時間保底）：粉末化仍綁捲動，但捲得比這快時影片以這個速度追趕捲動位置
 * （每秒最多前進整段的 1/1.5），捲得慢（粉末化區間 214vh，每秒少於約 143vh）完全 1:1，往回捲直接倒回。
 * 跟 1217 否決的「標題從第一格原速追趕」不同：那是固定照影片原速（6 秒）播、捲多快都一樣慢；這裡只限最高速度
 */
export const HERO_TITLE_DISSOLVE_MIN_S = 1.5;

/**
 * 標題影片綁捲動播放（字粉末化消失）的區間，原本沿用 1217 前標題淡入完成處（T3 + 60）到原本文字標題退場結束，
 * 1217 整段往後挪 100vh，1218 依比例拉長（見 TITLE_HOLD）。
 * 這段之前標題停在第一格（完整的字）。1222 起 4-3 最晚在 HERO_C4_3_PUSH 終點（這段前約 100vh）熄滅，
 * 捲多快標題都會在粉末化前出現（1217～1222 原速播時，捲得快的人可能直接看到粉末化到一半）。往回捲會倒著播
 */
export const HERO_TITLE_SCRUB = range(T3 + TITLE_HOLD, T3 + TITLE_HOLD + TITLE_SCRUB_LEN);

export type HeroLocale = 'zh' | 'en';

/**
 * 標題影片（1116 交件 Title 動畫，已轉成逐格 keyframe）：Pad 與 Mob 共用 pad 版（2026-11-17 確認）。
 * PC（1920×1080）、Pad（1024×1364）整支放進舞台（stage-contain）：影片底是純黑，多出來的邊看不出來；
 * 原本 cover 時 Pad 直片放在橫式視窗（筆電 1024～1279 寬）會放大到字超出視窗上下。
 * Mob 見 HERO_TITLE_MOB_H。
 * 4-3 播完（火熄滅：原速播到 C4_3_FIRE_OUT_S，或捲到 HERO_C4_3_PUSH 終點）就依時間淡入（afterSequence + TITLE_AFTER_C4）；
 * 捲回 T3 前序列重置，標題跟著隱藏。關鍵幀在 T3 前是 0 只是保險：4-3 在 T3 才觸發，之前不可能播完
 */
/**
 * 設計師回饋 #130：PC 標題等比放大，1280 為一倍（影片畫 1280 寬）、照寬度線性放大到 1920 封頂（1.5 倍），不看舞台高。
 * keepH：中文直書的字佔影片高約 56%（英文約 34%），舞台再扁也留住中間 60%
 */
export const HERO_TITLE_PC_FIT = { maxW: ULTRA_BREAKPOINTS, keepH: 0.6 };

/**
 * 設計師回饋 #127「MOB是PAD版影片檔，頂高左右向內裁切」：Mob 用 Pad 版影片，高度頂滿、水平置中、左右裁掉。
 * 格子高 = 設計畫布高，放在設計畫布中央：手機舞台比 9:16 直（100lvh 一定是），設計畫布 cover 時高度剛好等於舞台高，
 * 影片寬（約 1.33 倍畫布寬）超出舞台的左右兩側被裁掉；字在影片中間（中文約佔寬 11%、英文 38%），360 寬也完整。
 * 橫拿的手機設計畫布是 contain（高度頂滿、置中直欄），影片一樣高度頂滿、裁在直欄裡。
 * 原本（1116～1222）照「影片頂裝置寬」寬度頂滿，字只有稿上的約 3/4 大
 */
export const HERO_TITLE_MOB_H = H;

function title(d: Device, locale: HeroLocale): ElementConfig {
  const name = `title${locale === 'en' ? '_en' : ''}_${d === 'pc' ? 'pc' : 'pad'}`;
  const sprite =
    d === 'pc'
      ? video(name, 1920, 1080)
      : d === 'pad'
        ? video(name, 1024, 1364)
        : video(name, (HERO_TITLE_MOB_H * 1024) / 1364, HERO_TITLE_MOB_H);
  return {
    id: 'title',
    sprite,
    frameMode: 'hold',
    holdFrame: 0,
    cover: d === 'mob' ? undefined : 'stage-contain',
    containWidth: d === 'pc' ? HERO_TITLE_PC_FIT : undefined,
    playback: { mode: 'scroll', range: HERO_TITLE_SCRUB, minDurationS: HERO_TITLE_DISSOLVE_MIN_S },
    afterSequence: true,
    afterSequenceFade: TITLE_AFTER_C4,
    keyframes: [
      { p: 0, x: 0.5, y: 0.5, opacity: 0, layer: 16 },
      { p: at(T3) - EPS, opacity: 0 },
      { p: at(T3), opacity: 1 },
    ],
  };
}

/** 影片序列（三載具相同） */
export const HERO_SEQUENCE: SequenceConfig = {
  steps: [
    { trigger: at(T1), play: '4-1', then: '4-2' },
    { trigger: at(T3), play: '4-3' },
  ],
  // 設計師回饋（2026-10-20）：影片之間直接切，不淡入淡出
  fade: 0,
};

/** mobCrop：橫式幻燈片載 mob 裁切版（由 heroMobCrop() 依舞台決定） */
export const heroScene = (d: Device, locale: HeroLocale = 'zh', mobCrop = false): SceneConfig => ({
  design: { w: W, h: H },
  fit: 'smart',
  anchor: { x: 0.5, y: 0.5 },
  background: [{ p: 0, color: '#000000' }],
  elements: [
    // C1 窗內小火 → 越燒越旺（C1～C3 HERO_FAST 倍速：C1～C2 見 fast()、C3 見 c3()）
    slide('1-1', image('1-1', W, H, true), { layer: 1, hideAt: fast(136) }),
    // 1-1～1-3 是開場 Loading 要等的首屏圖（gate），其餘素材與影片都在背景載
    slide('1-2', { ...image('1-2'), gate: true }, { layer: 2, fadeIn: [fast(59.5), fast(119)], hideAt: fast(221) }),
    slide('1-3', { ...image('1-3'), gate: true }, { layer: 3, fadeIn: [fast(136), fast(195.5)], hideAt: fast(425) }),
    // C2 火焰延燒出窗外、佔滿畫面：2-1 從原尺寸 zoom in 到 1.6，2-2 原尺寸淡入。
    // 2-1 起是橫式（2-1 是 1217 交件、2-2 起 1209 定稿）：不跟場景的 smart，cover 舞台；
    // 桌機在 1-3（置中直欄）→ 2-1 淡入時兩側黑邊被填滿。2-1 的 zoom 保留（使用者 2026-12-17 確認）
    slide('2-1', wide('2-1', mobCrop), {
      layer: 4,
      fadeIn: [fast(323), fast(391)],
      hideAt: fast(527),
      zoom: [[fast(323), 1], [fast(527), 1.6]],
      cover: 'stage',
    }),
    // 2-2 停留到 C3 起點（原始 102vh），3-1 蓋滿後再停一下才隱藏
    slide('2-2', wide('2-2', mobCrop), { layer: 5, fadeIn: [fast(459), fast(527)], hideAt: c3(85), cover: 'stage' }),
    // C3 人物剪影往畫面中心走，被前景火焰遮住（位置是以原始 3-1 淡入起點為 0 的原始 vh，見 c3()）
    slide('3-1', wide('3-1', mobCrop), { layer: 6, fadeIn: [c3(0), c3(68)], hideAt: c3(170), cover: 'stage' }),
    slide('3-2', wide('3-2', mobCrop), { layer: 7, fadeIn: [c3(102), c3(170)], hideAt: c3(255), cover: 'stage' }),
    slide('3-3', wide('3-3', mobCrop), { layer: 8, fadeIn: [c3(187), c3(255)], hideAt: c3(340), cover: 'stage' }),
    slide('3-4', wide('3-4', mobCrop), { layer: 9, fadeIn: [c3(272), c3(340)], hideAt: c3(425), cover: 'stage' }),
    slide('3-5', wide('3-5', mobCrop), { layer: 10, fadeIn: [c3(357), c3(425)], hideAt: c3(578), cover: 'stage' }),
    // 3-6：從 3-5 淡入，在 V0 硬切成影片（構圖與影片首格相同）。
    // 之後墊在 3-6v 下面撐到 V1 才一起消失：影片還沒載到、或 seek 到還沒緩衝的位置時（drawImage 不畫），
    // 看到的是 3-6 而不是黑底（設計師回饋 1223「PAD 海浪動畫還沒載入會一片黑」）；影片到了就整個蓋過去
    slide('3-6', wide('3-6', mobCrop), { layer: 11, fadeIn: [c3(510), c3(578)], hideAt: V1, cover: 'stage' }),
    // 3-6v 橫式影片（1209 定稿 C03 轉場火焰 firewave，重新編碼成逐格 keyframe（-g 1、crf 24）才能順暢 scrub）：
    // 前後硬切、捲動 scrub，播完切成全黑（背景）；不跟場景的 smart，桌機滿版、平板手機高度頂滿左右裁。
    // 整頁最大的單一素材（6.9MB，mob 裁切版 2.9MB）：捲到 VIDEO_LOAD_FROM 才開始載，不跟前面的幻燈片、C4 影片搶頻寬
    slide('3-6v', { ...wideVideo('3-6', mobCrop), loadFrom: at(VIDEO_LOAD_FROM) }, {
      layer: 12,
      cutIn: V0,
      hideAt: V1,
      cover: 'stage',
      playback: { mode: 'scroll', range: range(V0, V1) },
    }),
    // C4：4-1 在 T1 從黑底硬切出現，越過 T1 後交給序列；4-2、4-3 完全由序列控制
    // 捲得快時 push 往前快轉，ROLL_IN 前一定播完，說明文字才會照位置從底部進場
    slide('4-1', c4('4-1', d).sprite, {
      layer: 13,
      cutIn: T1,
      playback: { mode: 'trigger', push: range(T1, ROLL_IN) },
      cover: c4('4-1', d).cover,
    }),
    slide('4-2', c4('4-2', d).sprite, { layer: 14, hidden: true, playback: { mode: 'loop' }, cover: c4('4-2', d).cover }),
    // 4-3 熄滅退場：1217 改成不綁捲動、照原速播；1222 改回綁捲動（push，見 HERO_C4_3_PUSH），停住不捲時照原速播完；
    // 1223 push 改加速播（C4_3_PUSH_RATE），不再逐格 seek。
    // 火熄滅（原速播到 C4_3_FIRE_OUT_S 或捲到 push 終點）就當播完、消失（最後一段、fade 0，直接切到背景），標題接著淡入
    slide('4-3', c4('4-3', d).sprite, {
      layer: 15,
      hidden: true,
      playback: { mode: 'trigger', push: HERO_C4_3_PUSH, endAt: C4_3_FIRE_OUT_S, pushRate: C4_3_PUSH_RATE },
      cover: c4('4-3', d).cover,
    }),
    title(d, locale),
  ],
  sequence: HERO_SEQUENCE,
});

/** 0 → 1 → 0：進場淡入、退場淡出 */
export function presence(cue: HeroCue, p: number): number {
  const { in: [a, b], out: [c, d] } = HERO_TEXT[cue];
  if (p < c) return EASE.out(clamp01((p - a) / (b - a)));
  return 1 - EASE.in(clamp01((p - c) / (d - c)));
}

/** 向上滾動的進度 0 → 1（區間外夾住） */
export function scrollT(cue: HeroScrollCue, p: number): number {
  const [a, b] = HERO_SCROLL[cue];
  return clamp01((p - a) / (b - a));
}

/** 4-2 已顯示（區 0 播完或已進區 1），名單才可見 */
export function c4Mid(seq: SequenceState | null): boolean {
  return !!seq && (seq.step > 0 || (seq.step === 0 && seq.phase === 'ended'));
}
