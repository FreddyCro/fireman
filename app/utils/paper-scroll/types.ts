// 場景設定檔的型別。所有數值都是「進度 p（0～1）的函數」，往回捲自然可逆。
import type { EdgeMaskConfig } from './edge-mask';

export type EaseName = 'linear' | 'in' | 'out' | 'inOut';
export type FrameMode = 'time' | 'scroll' | 'hold';
export type LoopMode = 'repeat' | 'pingpong' | 'clamp';

export type NumericProp = 'x' | 'y' | 'scale' | 'rot' | 'opacity' | 'fps';

export interface Keyframe {
  p: number;
  /** 由前一幀到此幀所用的 easing（預設 linear） */
  ease?: EaseName;
  /** x、y 為設計畫布的 0～1 比例；rot 為度 */
  x?: number;
  y?: number;
  scale?: number;
  rot?: number;
  opacity?: number;
  fps?: number;
  /** 階梯屬性：取最後一個 p <= 進度 的值 */
  layer?: number;
}

export interface SpriteConfig {
  /** 素材路徑；有 srcs 時只當快取 key（不載入），需全場景唯一 */
  src: string;
  /** 一格一個檔（逐格分開交件的插畫）：frames 必須等於 srcs.length，每格的 cellW／cellH 相同 */
  srcs?: string[];
  /** video：src 是影片，frames 固定 1，cellW／cellH 是影片在設計畫布上的尺寸 */
  kind?: 'image' | 'video';
  frames: number;
  cellW: number;
  cellH: number;
  /** 定位與旋轉錨點（格子的比例），預設 [0.5, 1] 底部中央 */
  anchor?: [number, number];
  /**
   * 首屏素材：場景一等到所有 priority 素材載完就開始繪製，其餘素材在背景繼續載、載到才畫。
   * 場景裡沒有任何 priority 時維持舊行為（全部載完才開始）。
   */
  priority?: boolean;
  /**
   * 捲到這個進度（p）才開始載：給很大、離首屏很遠的素材（例：hero 3-6v 影片），不跟前面的素材搶頻寬。
   * 不進 priority 以外的依序佇列；還沒載到時跟其他載入中的素材一樣先不畫
   */
  loadFrom?: number;
  /**
   * 開場 Loading 要等它（見 usePaperScene onLoadProgress）：首屏看得到的圖。priority 一定算；
   * 場景裡沒有任何 priority／gate 時，Loading 等所有不延後載入的圖。影片一律不算（背景載，沒到時畫 poster）
   */
  gate?: boolean;
  /**
   * 只配 kind: 'video'：影片還沒有第一格（載入中、逾時、被擋、暫時釋放）時改畫這張靜態圖，影片到了自動接手。
   * rect 是圖在格子裡的位置 [x, y, w, h]（格子的比例，可超出 0～1），圖整張畫進去；
   * 圖要不透明、底色和影片一樣（例：hero 4-x 火球影片黑底，用同一支動畫的靜態格 ending/fire-loop.jpg）
   */
  poster?: { src: string; rect: [number, number, number, number] };
}

/**
 * 影片播放方式：scroll 依進度區間 scrub（素材需逐格 keyframe）；loop 依時鐘循環播放，看不到時暫停；
 * trigger 由場景的 sequence 控制播放與重置（見 sequence.ts）。
 * trigger 的 push：播放中捲得比影片快時，依捲動在區間內的位置往前快轉（只往前），捲到區間終點必定播完——
 * 序列也在這時把它當播完，接在後面的東西（afterSequence）不會因為使用者捲太快而整段錯過。
 * trigger 的 endAt（秒）：播到這裡序列就當播完、往下走（影片尾段是不需要等的空白，例：火熄滅後的全黑）；
 * 影片本身照播到底，但畫面已交給 then（沒有 then 的最後一段淡到背景）。進區後的時間保險也改以 endAt 算（見 video.ts videoEnded）
 * trigger 的 pushRate：push 改成「加速播」——不逐格 seek，改依影片落後捲動位置的秒數調 playbackRate（1～max 倍，
 * 約 catchUpS 秒追上，見 video.ts chaseRate），沒落後就原速。關鍵幀間隔大的影片（例：hero 4-3，約 12 格一個）逐格 seek
 * 會卡在舊的一格再跳。捲過區間終點時，剩下的以 max 倍 finishS 秒內播得完就照 max 倍播完（中途的畫面照樣播出來），
 * 來不及（或沒設 finishS）才 seek 到結尾一次；等結尾那一格真的畫出來（或 1 秒保險）序列才把它當播完（見 scene.ts）。
 * pushRate 的 tail：結尾段一定要播出來（例：4-3 回光返照）——捲過終點時還沒到 tail.fromS，就 seek 到 tail.fromS
 * （max 倍 finishS 秒內到得了就照 max 倍播過去）而不是結尾；從 tail.fromS 起（推進中也一樣）最快 tail.rate 倍，播到結尾。
 * scroll 的 minDurationS：限速 scrub——往前最快 minDurationS 秒播完整段（捲太快時影片以這個速度追趕捲動位置），
 * 捲得比這慢時完全綁捲動，往回直接跟上（見 video.ts chaseScrub）
 */
export type PlaybackConfig =
  | { mode: 'scroll'; range: [number, number]; minDurationS?: number }
  | { mode: 'loop' }
  | {
      mode: 'trigger';
      push?: [number, number];
      endAt?: number;
      pushRate?: { max: number; catchUpS?: number; finishS?: number; tail?: { fromS: number; rate: number } };
    };

/** 序列的一段：捲動進度正向越過 trigger 時從頭播放 play，播完接 then（通常是 loop 影片）；沒有 then 就淡到背景 */
export interface SequenceStep {
  trigger: number;
  play: string;
  then?: string;
}

export interface SequenceConfig {
  /** 依 trigger 遞增 */
  steps: SequenceStep[];
  /** 交叉淡化毫秒數，預設 400 */
  fade?: number;
}

export interface ClipConfig {
  /** 參考元素 id，rect 是它目前繪製格子的比例 [x, y, w, h] */
  ref: string;
  rect: [number, number, number, number];
  from?: number;
  until?: number;
  /** 解除前 fade 這段進度內把裁切矩形放大到 4×，避免突然跳出 */
  fade?: number;
}

export interface Trigger {
  p: number;
  set: Partial<Omit<ElementConfig, 'id' | 'sprite' | 'keyframes' | 'triggers'>>;
}

export interface ElementConfig {
  id: string;
  sprite: SpriteConfig;
  frameMode: FrameMode;
  /** time 模式 */
  fps?: number;
  phase?: number | 'random';
  /**
   * time 模式的逐格交叉淡化（幻燈片淡入淡出）：每格完整停 holdMs，再用 fadeMs 淡到下一格（smoothstep）。
   * 設了就取代 fps（一格的週期 = holdMs + fadeMs）；淡化期間每幀重新合成
   */
  timeCrossfade?: { holdMs: number; fadeMs: number };
  /** scroll 模式：二選一。pxPerFrame 每捲 N px 換一格；range 把進度區間平均分給各格 */
  pxPerFrame?: number;
  range?: [number, number];
  loop?: LoopMode;
  /** 每 tick 最多前進幾格（0 = 不限），預設 1 */
  maxStepPerTick?: number;
  /**
   * scroll + range 才有效：格與格之間交叉淡化的長度（進度 p），以交界為中心；0 或省略 = 硬切。
   * 開啟後格數直接由進度決定（不經過 maxStepPerTick），見 frame.ts scrollBlend
   */
  crossfade?: number;
  /** hold 模式 */
  holdFrame?: number;
  /** 換格時的隨機擺動：rot 度、px 設計畫布像素 */
  jitter?: { rot?: number; px?: number };
  clip?: ClipConfig;
  /** 僅 sprite.kind = 'video' */
  playback?: PlaybackConfig;
  /**
   * stage：不跟場景的 fit，格子自己 cover 整個舞台、置中裁切（例：桌機直式窄欄中間插一支橫式滿版影片）。
   * stage-contain：同樣不跟場景的 fit，但整格放進舞台、不裁切（例：黑底標題影片，字不能超出視窗）。
   * x、y 不作用，scale、opacity 照常；不受設計畫布的裁切範圍限制。
   * 來源必須不透明（jpg、影片）：交叉淡化時直接把下一格疊在上面（見 scene.ts draw），透明圖會殘留前一格
   */
  cover?: 'stage' | 'stage-contain';
  /**
   * 只配 cover: 'stage-contain'：不再整格放進舞台，改成只依舞台寬度等比縮放——格子寬 = min(舞台寬, maxW)（CSS px）。
   * 舞台比格子扁時上下會裁掉一點，但格子中間 keepH 比例的高度（字的範圍）一定留在舞台內（太扁就再縮小）。
   * 例：PC 標題影片「1280 為一倍、等比放大到 1920 封頂」（設計師回饋 #130，見 utils/01.hero/scene.ts title()）
   */
  containWidth?: { maxW: number; keepH: number };
  /** 場景 sequence 最後一段播完前一律不顯示（opacity 0）；例：等收尾影片播完才出現的標題 */
  afterSequence?: boolean;
  /**
   * afterSequence 的元素在序列播完後依時間淡入（序列自然播完才淡；捲回、跳轉造成的「已播完」直接顯示）。
   * holdMs：淡入完成後至少完整停這麼久，scroll 影片才開始 scrub（捲得再快，第一格也看得到 holdMs）；
   * 停完之後若已捲過 scrub 起點，從第一格開始追（配 PlaybackConfig scroll 的 minDurationS 限速）
   */
  afterSequenceFade?: { delayMs: number; durationMs: number; holdMs?: number };
  /** 四邊淡出成透明（見 edge-mask.ts）；cover: 'stage' 的元素不支援 */
  edgeMask?: EdgeMaskConfig;
  /**
   * 設計畫布上、這個元素格子以外的部分塗成底色，透明度跟元素一樣。
   * 用在效果框：比框高的長圖（樓梯）疊在下面時，框外露出的部分一起蓋掉。cover: 'stage' 的元素不支援
   */
  matte?: boolean;
  /**
   * 設計畫布上下緣淡入底色，值是淡出帶佔設計畫布高的比例（只在 fit: contain 時有意義）。
   * contain 會把元素裁在設計畫布裡：比畫布高的長圖（例：超哥樓梯往下看）在舞台比設計比例高時，
   * 上下會被裁出一刀硬邊。edgeMask 跟著圖走、管不到這一刀，所以另外在畫布邊上疊一層底色漸層。
   * 漸層畫在這個元素之上、之後的元素之下，不透明度跟元素一樣。
   * window：只露出設計畫布上的一段 [上, 下]（設計畫布高的比例），元素裁在這段裡、漸層畫在這段的上下緣，
   * top／bottom 改成這段高度的比例；省略 = 整張畫布。
   * 用在設計畫布比其他段落高很多的載具（例：Pad 直式畫布 1024 高，樓梯照 PC「畫布高 ÷ 插畫高」的比例只露出中間一段）。
   * grain：淡出帶的顆粒強度（同 EdgeMaskConfig.grain，見 edge-mask.ts designFadeAlpha）；0 或省略 = 平滑漸層。
   * 顆粒帶依裝置像素尺寸產生一次、快取，固定在畫布／window 的邊上，不跟著圖平移
   */
  designFade?: { top?: number; bottom?: number; window?: [number, number]; grain?: number };
  keyframes: Keyframe[];
  triggers?: Trigger[];
}

export interface BackgroundStop {
  p: number;
  color: string;
}

/**
 * cover：填滿舞台、裁掉多出來的部分。contain：整張放進舞台，其餘露出背景色。
 * smart：cover 會裁掉超過 maxCrop 的寬或高時改用 contain（直式素材：手機 cover、桌機變置中直欄）。
 */
export type FitMode = 'cover' | 'contain' | 'smart';

export interface SceneConfig {
  design: { w: number; h: number };
  /** 預設 cover */
  fit?: FitMode;
  /** smart 模式容許 cover 裁掉的比例，預設 0.25 */
  maxCrop?: number;
  /** 設計畫布最多放大到幾倍（例：1 = 大螢幕不放大，多出來的露出背景色）；預設不限 */
  maxScale?: number;
  /** 設計畫布在舞台中的對齊，預設靠上置中 {x: 0.5, y: 0} */
  anchor?: { x: number; y: number };
  background: BackgroundStop[];
  elements: ElementConfig[];
  /** 「捲到定點自動播放、播完接下一段」的影片序列；成員元素的 opacity 由它覆寫 */
  sequence?: SequenceConfig;
}
