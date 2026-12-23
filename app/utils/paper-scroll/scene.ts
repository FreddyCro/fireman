// 場景核心。update() 把進度與 dt 變成每個元素的「格數 + 繪製狀態」，
// draw() 依圖層排序後畫到 canvas。所有狀態都是進度的函數，往回捲自然可逆。
import { Composer } from './compose';
import { designFadeStops, type DesignFadeSide } from './edge-mask';
import { advanceTime, loopIndex, scrollBlend, scrollTargetRaw, stepToward, timeBlend } from './frame';
import { hexToRgb, sampleColor, sampleNumber, sampleStep } from './keyframes';
import { INITIAL_SEQUENCE, advanceSequence, sequenceOpacities, type SequenceState } from './sequence';
import type { ClipConfig, ElementConfig, PlaybackConfig, SceneConfig, SpriteConfig } from './types';
import {
  applySequenceEvent,
  chaseScrub,
  presentedFrames,
  pushEndTime,
  releaseVideo,
  resumeVideo,
  scrubFraction,
  suspendVideo,
  syncVideo,
  videoDrawable,
  videoEnded,
} from './video';
import type { ComposeLayer } from './compose';
import { fitTransform, type CoverTransform } from './viewport';

export type ModeOverride = 'config' | 'time' | 'scroll';

export interface LoadedStrip {
  source: CanvasImageSource;
  /** 圖檔實際像素 ÷ 設定的 cellW×frames；交 2× 圖不用改設定 */
  pixelRatio: number;
  /** sprite.kind = 'video' 時就是 source，播放由 syncVideo 控制 */
  video?: HTMLVideoElement;
  /** sprite.srcs：一格一個檔，各自的 source 與 pixelRatio（此時 source 是第一格） */
  frames?: { source: CanvasImageSource; pixelRatio: number }[];
  /** 影片的網址：暫時釋放（suspendVideos）後載回用 */
  url?: string;
}

/** needsDraw 的量化：x、y、scale 到 1/10000（設計畫布 1080 寬約 0.1px）、透明度到 1/255、角度到 0.01° */
export const quantize = (v: number, steps: number) => Math.round(v * steps);

/** 第 frame 格要從哪張圖的哪個位置取（裝置像素） */
export function frameSource(strip: LoadedStrip, frame: number, cellW: number) {
  const f = strip.frames?.[frame];
  if (f) return { source: f.source, pr: f.pixelRatio, sx: 0 };
  return { source: strip.source, pr: strip.pixelRatio, sx: frame * cellW * strip.pixelRatio };
}

export interface ElementRuntime {
  config: ElementConfig;
  /** time 模式累積的格數（浮點） */
  acc: number;
  phase: number;
  /** scroll 模式目前的 raw index */
  raw: number;
  frame: number;
  /** 逐格交叉淡化（crossfade）：淡入中的下一格與它的權重；沒有淡化時 mix = 0 */
  next?: number;
  mix?: number;
  jitterRot: number;
  jitterX: number;
  jitterY: number;
  /** playback scroll 目前 scrub 到區間的哪裡（0～1）；限速 scrub 時會落後捲動位置（見 video.ts chaseScrub） */
  scrub?: number;
}

/** pushRate 影片捲過 push 終點後，最多等多久（ms）結尾那一格畫出來；超過就當播完，seek 卡住時序列不會停住 */
export const PUSH_END_TIMEOUT_MS = 1000;

export interface TickInput {
  progress: number;
  scrollPx: number;
  dtMs: number;
  /** 序列用的時鐘（ms），通常是 performance.now()；沒有 sequence 的場景可不給 */
  nowMs?: number;
}

export interface DrawState {
  x: number;
  y: number;
  scale: number;
  rot: number;
  opacity: number;
  layer: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 套用所有 p <= 進度 的 trigger（依序覆蓋），再套全域覆寫；hold 不被覆寫 */
export function resolveConfig(base: ElementConfig, progress: number, override: ModeOverride = 'config'): ElementConfig {
  let cfg = base;
  for (const t of base.triggers ?? []) if (t.p <= progress) cfg = { ...cfg, ...t.set };
  if (override !== 'config' && cfg.frameMode !== 'hold') cfg = { ...cfg, frameMode: override };
  return cfg;
}

/** 更新 rt 的內部狀態並回傳要顯示的格 */
export function nextFrame(rt: ElementRuntime, cfg: ElementConfig, input: TickInput, reduceMotion = false): number {
  const { frames } = cfg.sprite;
  const loop = cfg.loop ?? 'repeat';
  switch (cfg.frameMode) {
    case 'hold':
      return loopIndex(cfg.holdFrame ?? 0, frames, 'clamp');
    case 'time': {
      rt.mix = 0;
      if (reduceMotion) return 0;
      const xf = cfg.timeCrossfade;
      const fps = xf ? 1000 / (xf.holdMs + xf.fadeMs) : sampleNumber(cfg.keyframes, 'fps', input.progress, cfg.fps ?? 8);
      rt.acc = advanceTime(rt.acc, input.dtMs, fps);
      if (xf) {
        const b = timeBlend(rt.acc + rt.phase, frames, loop, xf.holdMs / (xf.holdMs + xf.fadeMs));
        rt.next = b.next;
        rt.mix = b.mix;
        return b.frame;
      }
      return loopIndex(Math.floor(rt.acc + rt.phase), frames, loop);
    }
    case 'scroll': {
      if (cfg.crossfade && cfg.range) {
        const b = scrollBlend(input.progress, cfg.range, frames, cfg.crossfade);
        rt.raw = b.frame;
        rt.next = b.next;
        rt.mix = b.mix;
        return b.frame;
      }
      rt.mix = 0;
      const target = scrollTargetRaw({
        progress: input.progress,
        scrollPx: input.scrollPx,
        frames,
        pxPerFrame: cfg.pxPerFrame,
        range: cfg.range,
      });
      rt.raw = stepToward(rt.raw, target, cfg.maxStepPerTick ?? 1);
      return loopIndex(rt.raw, frames, loop);
    }
  }
}

export function drawStateOf(cfg: ElementConfig, p: number): DrawState {
  return drawStateInto(cfg, p, { x: 0, y: 0, scale: 1, rot: 0, opacity: 1, layer: 0 });
}

/** 同 drawStateOf，寫進既有物件（場景每幀重複使用，不配置新物件） */
export function drawStateInto(cfg: ElementConfig, p: number, out: DrawState): DrawState {
  const k = cfg.keyframes;
  out.x = sampleNumber(k, 'x', p, 0.5);
  out.y = sampleNumber(k, 'y', p, 0.5);
  out.scale = sampleNumber(k, 'scale', p, 1);
  out.rot = sampleNumber(k, 'rot', p, 0);
  out.opacity = sampleNumber(k, 'opacity', p, 1);
  out.layer = sampleStep(k, 'layer', p, 0);
  return out;
}

/** null = 不裁切；數字 = 裁切矩形的放大倍率（fade 段由 1 平滑到 4） */
export function clipExpand(clip: ClipConfig, p: number): number | null {
  const from = clip.from ?? -Infinity;
  const until = clip.until ?? Infinity;
  const fade = clip.fade ?? 0;
  if (p < from || p >= until) return null;
  if (fade <= 0 || p < until - fade) return 1;
  const t = (p - (until - fade)) / fade;
  return 1 + 3 * t * t * (3 - 2 * t);
}

/** 元素目前繪製的格子在設計畫布上的矩形（忽略旋轉） */
export function cellRect(sprite: SpriteConfig, state: DrawState, design: { w: number; h: number }): Rect {
  const [ax, ay] = sprite.anchor ?? [0.5, 1];
  const w = sprite.cellW * state.scale;
  const h = sprite.cellH * state.scale;
  return { x: state.x * design.w - ax * w, y: state.y * design.h - ay * h, w, h };
}

/**
 * cover: 'stage' 元素的縮放：格子蓋滿舞台；'stage-contain' 整格放進舞台（CSS px）。
 * stage-contain 加 containWidth：只看舞台寬、寬度封頂在 maxW，格子中間 keepH 的高度不超出舞台
 */
export function stageCoverScale(
  sprite: SpriteConfig,
  stage: { w: number; h: number },
  mode: NonNullable<ElementConfig['cover']> = 'stage',
  containWidth?: ElementConfig['containWidth'],
): number {
  if (mode === 'stage-contain' && containWidth) {
    const { maxW, keepH } = containWidth;
    return Math.min(Math.min(stage.w, maxW) / sprite.cellW, stage.h / (sprite.cellH * keepH));
  }
  const fit = mode === 'stage-contain' ? Math.min : Math.max;
  return fit(stage.w / sprite.cellW, stage.h / sprite.cellH);
}

export function clipRect(clip: ClipConfig, ref: Rect, expand: number): Rect {
  const [fx, fy, fw, fh] = clip.rect;
  const w = ref.w * fw;
  const h = ref.h * fh;
  const cx = ref.x + ref.w * fx + w / 2;
  const cy = ref.y + ref.h * fy + h / 2;
  return { x: cx - (w * expand) / 2, y: cy - (h * expand) / 2, w: w * expand, h: h * expand };
}

export function sortByLayer<T extends { layer: number }>(entries: T[]): T[] {
  return [...entries].sort((a, b) => a.layer - b.layer); // Array.prototype.sort 是穩定排序
}

interface Resolved {
  cfg: ElementConfig;
  state: DrawState;
}

/** 繪製順序（場景內重複使用、原地排序）；i 是設定裡的順序，同圖層時照設定順序，跟 sortByLayer 一樣 */
interface OrderEntry {
  rt: ElementRuntime;
  layer: number;
  i: number;
}
const byLayer = (a: OrderEntry, b: OrderEntry) => a.layer - b.layer || a.i - b.i;

const blankLayer = (): ComposeLayer => ({ source: null as unknown as CanvasImageSource, sx: 0, sy: 0, sw: 0, sh: 0, weight: 0 });

/** 影片還沒第一格時畫 poster：整張圖畫進格子（左上角 ox、oy，大小 cellW×cellH）裡 rect 比例的位置 */
function drawPoster(
  ctx: CanvasRenderingContext2D,
  poster: LoadedStrip,
  rect: [number, number, number, number],
  ox: number,
  oy: number,
  cellW: number,
  cellH: number,
) {
  const [x, y, w, h] = rect;
  ctx.drawImage(poster.source, ox + x * cellW, oy + y * cellH, w * cellW, h * cellH);
}

function setLayer(out: ComposeLayer, strip: LoadedStrip, frame: number, cellW: number, cellH: number, weight: number) {
  const s = frameSource(strip, frame, cellW);
  out.source = s.source;
  out.sx = s.sx;
  out.sy = 0;
  out.sw = cellW * s.pr;
  out.sh = cellH * s.pr;
  out.weight = weight;
}

export class PaperScene {
  override: ModeOverride = 'config';
  reduceMotion = false;
  progress = 0;
  readonly runtimes: ElementRuntime[];
  /** 影片序列目前的狀態（沒有 sequence 的場景永遠是 INITIAL_SEQUENCE）；物件只在狀態改變時換新 */
  sequence: SequenceState = INITIAL_SEQUENCE;
  /** 還在載入中的素材 src（漸進載入時由外部維護）：序列不能把還沒載到的影片當成播完而跳過 */
  readonly pending = new Set<string>();
  private resolved = new Map<string, Resolved>();
  private srcOf: Map<string, string>;
  /** trigger 影片的播放設定：push 終點（捲過就當播完）、endAt（播到這裡就當播完） */
  private triggerOf: Map<string, Extract<PlaybackConfig, { mode: 'trigger' }>>;
  private composer = new Composer();
  /** 以下都是每幀重複使用的容器，免得每幀配置新物件 */
  private seqOpacity = new Map<string, number>();
  private order: OrderEntry[];
  private one: ComposeLayer[] = [blankLayer()];
  private two: ComposeLayer[] = [blankLayer(), blankLayer()];
  /** 上次 draw 時的畫面參數（見 needsDraw）；空陣列＝一定要重畫 */
  private drawnSig: (number | string)[] = [];
  /** 每支影片最後一次真的畫到 canvas 上的秒數（seek 完成、有畫面時才記）；pushRate 捲過終點時等它到結尾 */
  private presented = new Map<HTMLVideoElement, number>();
  /** pushRate 影片捲過 push 終點的時刻；seq 是當時序列的 since，重新進區（since 不同）就重新計時 */
  private pushEndAt = new Map<string, { seq: number; at: number }>();
  private nextSig: (number | string)[] = [];
  /** sourceOf 的結果（每幀重複使用）：要畫的 strip；rect 有值＝畫的是 poster */
  private src: { strip: LoadedStrip | null; rect: [number, number, number, number] | null } = { strip: null, rect: null };
  /** suspendVideos 釋放、還沒 resumeVideos 載回的影片 */
  private suspended = new Set<LoadedStrip>();

  constructor(
    readonly config: SceneConfig,
    private strips: Map<string, LoadedStrip>,
    /** 影片的 poster（SpriteConfig.poster），key 是影片的 sprite.src；載到才放進來 */
    private posters: Map<string, LoadedStrip> = new Map(),
  ) {
    this.srcOf = new Map(config.elements.map((e) => [e.id, e.sprite.src]));
    this.triggerOf = new Map(config.elements.flatMap((e) => (e.playback?.mode === 'trigger' ? [[e.id, e.playback]] : [])));
    this.runtimes = config.elements.map((e) => ({
      config: e,
      acc: 0,
      phase: e.phase === 'random' ? Math.random() * e.sprite.frames : (e.phase ?? 0),
      raw: 0,
      frame: 0,
      jitterRot: 0,
      jitterX: 0,
      jitterY: 0,
    }));
    this.order = this.runtimes.map((rt, i) => ({ rt, layer: 0, i }));
  }

  update(input: TickInput) {
    this.progress = input.progress;
    const overrides = this.advanceSequence(input);
    for (const rt of this.runtimes) {
      const cfg = resolveConfig(rt.config, input.progress, this.override);
      const frame = nextFrame(rt, cfg, input, this.reduceMotion);
      if (frame !== rt.frame) {
        rt.frame = frame;
        const j = cfg.jitter;
        rt.jitterRot = (Math.random() * 2 - 1) * (j?.rot ?? 0);
        rt.jitterX = (Math.random() * 2 - 1) * (j?.px ?? 0);
        rt.jitterY = (Math.random() * 2 - 1) * (j?.px ?? 0);
      }
      // 每個元素的 Resolved 物件建一次、之後每幀覆寫內容
      let r = this.resolved.get(rt.config.id);
      if (!r) this.resolved.set(rt.config.id, (r = { cfg, state: drawStateOf(cfg, input.progress) }));
      else drawStateInto((r.cfg = cfg), input.progress, r.state);
      const state = r.state;
      const o = overrides?.get(rt.config.id);
      if (o !== undefined) state.opacity = o;
      if (cfg.afterSequence) state.opacity *= this.afterSequenceOpacity(cfg, input.nowMs ?? 0);
      // scroll 影片：場景先算 scrub 到哪（閘門＝afterSequenceFade.holdMs、限速＝minDurationS），影片還沒載到也照算，載到時才接得上
      let scrub: number | undefined;
      if (cfg.playback?.mode === 'scroll') {
        const target = this.scrubOpen(cfg, input.nowMs ?? 0) ? scrubFraction(cfg.playback.range, input.progress) : 0;
        scrub = rt.scrub = rt.scrub === undefined ? target : chaseScrub(rt.scrub, target, input.dtMs, cfg.playback.minDurationS);
      }
      const video = this.strips.get(cfg.sprite.src)?.video;
      if (video && cfg.playback) syncVideo(video, cfg.playback, input.progress, state.opacity > 0.001, this.reduceMotion, scrub);
    }
  }

  /** afterSequence 元素的透明度係數：播完前 0；有 afterSequenceFade 時從播完那一刻起依時間 0 → 1 */
  private afterSequenceOpacity(cfg: ElementConfig, now: number): number {
    if (!this.sequenceDone()) return 0;
    const f = cfg.afterSequenceFade;
    if (!f) return 1;
    const t = (now - this.sequence.since - f.delayMs) / f.durationMs;
    return Math.min(Math.max(t, 0), 1);
  }

  /**
   * scroll 影片可以開始 scrub 了：afterSequenceFade 設了 holdMs 時，要等淡入完成後再停 holdMs（完整顯示第一格）；
   * 捲回、跳轉造成的「已播完」（since = -Infinity）直接開始。其他元素一律可以
   */
  private scrubOpen(cfg: ElementConfig, now: number): boolean {
    const f = cfg.afterSequenceFade;
    if (!cfg.afterSequence || f?.holdMs === undefined) return true;
    if (!this.sequenceDone()) return false;
    return now - this.sequence.since >= f.delayMs + f.durationMs + f.holdMs;
  }

  /**
   * pushRate 影片捲過 push 終點後：結尾那一格（seek 完成後）真的畫到 canvas 上才算播完，
   * 免得一捲過終點就收掉、最後的畫面（例：4-3 火熄滅）一格都沒畫到。最多等 PUSH_END_TIMEOUT_MS
   */
  private endPresented(id: string, video: HTMLVideoElement, push: [number, number], now: number): boolean {
    let mark = this.pushEndAt.get(id);
    if (!mark || mark.seq !== this.sequence.since) this.pushEndAt.set(id, (mark = { seq: this.sequence.since, at: now }));
    if (now - mark.at >= PUSH_END_TIMEOUT_MS) return true;
    const shown = this.presented.get(video);
    return shown !== undefined && Number.isFinite(video.duration) && shown >= pushEndTime(push, video.duration) - 1e-3;
  }

  /** sequence 已到最後一段且播完（沒有 sequence 視為已完成） */
  sequenceDone(): boolean {
    const steps = this.config.sequence?.steps;
    if (!steps?.length) return true;
    return this.sequence.step === steps.length - 1 && this.sequence.phase === 'ended';
  }

  private videoOf(id: string) {
    const src = this.srcOf.get(id);
    return src ? this.strips.get(src)?.video : undefined;
  }

  /** 推進序列、套用播放指令，回傳成員元素的 opacity 覆寫；沒有 sequence 回 null */
  private advanceSequence(input: TickInput): Map<string, number> | null {
    const cfg = this.config.sequence;
    if (!cfg) return null;
    const now = input.nowMs ?? 0;
    const { state, events } = advanceSequence(this.sequence, cfg, {
      p: input.progress,
      now,
      // 找不到影片（載入失敗）就當播完；有影片則連同「進區後經過的時間」一起判斷，play() 被拒絕也不會卡在 playing
      ended: (id) => {
        const trigger = this.triggerOf.get(id);
        const pastPush = input.progress >= (trigger?.push?.[1] ?? Infinity);
        const src = this.srcOf.get(id);
        const loading = !!src && this.pending.has(src);
        // 捲過 push 終點：影片已被快轉到結尾（還在載入的也一樣跳過），序列往下走；加速播（pushRate）的要等結尾那一格畫出來
        if (pastPush && (!trigger?.pushRate || loading)) return true;
        if (loading) return false;
        const v = this.videoOf(id);
        if (!v) return true;
        if (pastPush) return this.endPresented(id, v, trigger!.push!, now);
        return videoEnded(v, now - this.sequence.since, trigger?.endAt);
      },
      reduceMotion: this.reduceMotion,
    });
    this.sequence = state;
    for (const ev of events) {
      const v = this.videoOf(ev.id);
      if (!v) continue;
      applySequenceEvent(v, ev.type);
      this.presented.delete(v); // 回到第 0 格：上一輪畫過的結尾不算數
    }
    return sequenceOpacities(cfg, state, now, this.seqOpacity);
  }

  /** 給測試與除錯 */
  stateOf(id: string): DrawState | undefined {
    return this.resolved.get(id)?.state;
  }

  /** 設計畫布 → 舞台（CSS px）的變換 */
  transform(stage: { w: number; h: number }): CoverTransform {
    const { design, fit, anchor, maxCrop, maxScale } = this.config;
    return fitTransform(design, stage, fit, anchor, maxCrop, maxScale);
  }

  /**
   * 舞台離開畫面時呼叫：之後 update 不會再跑，syncVideo 沒機會暫停 loop 影片，這裡先停掉。
   * 回到畫面後 syncVideo 會照常 play。trigger 影片不碰（不循環，播完自己停；暫停反而會讓序列卡住）。
   */
  pauseLoops() {
    for (const rt of this.runtimes) {
      if (rt.config.playback?.mode !== 'loop') continue;
      const v = this.strips.get(rt.config.sprite.src)?.video;
      if (v && !v.paused) v.pause();
    }
  }

  /** 卸載時釋放影片（停止播放與背景緩衝） */
  dispose() {
    for (const s of this.strips.values()) if (s.video) releaseVideo(s.video);
    this.suspended.clear();
  }

  /**
   * 離場景很遠時（見 usePaperScene）暫時釋放所有影片：停止播放、拿掉 src 丟掉緩衝與解碼的畫面。
   * 之後 readyState 是 0，回來時場景先畫 poster（或墊在下面的靜態圖），resumeVideos 載回後自動接手
   */
  suspendVideos() {
    for (const s of this.strips.values()) {
      if (!s.video || !s.url || this.suspended.has(s)) continue;
      suspendVideo(s.video);
      this.presented.delete(s.video);
      this.suspended.add(s);
    }
  }

  /** 載回 suspendVideos 釋放的影片 */
  resumeVideos() {
    for (const s of this.suspended) resumeVideo(s.video!, s.url!);
    this.suspended.clear();
  }

  /**
   * 這個 sprite 現在要畫什麼，寫進 this.src：載到且（影片的話）有第一格就畫它；
   * 影片還沒第一格時改畫 poster（rect 有值）；都沒有回 false（不畫）
   */
  private sourceOf(sprite: SpriteConfig): boolean {
    const out = this.src;
    const strip = this.strips.get(sprite.src);
    if (strip && (!strip.video || videoDrawable(strip.video))) {
      out.strip = strip;
      out.rect = null;
      return true;
    }
    const poster = sprite.poster ? this.posters.get(sprite.src) : undefined;
    if (!poster) return false;
    out.strip = poster;
    out.rect = sprite.poster!.rect;
    return true;
  }

  /**
   * 看得到、是影片、但現在什麼都畫不出來（沒有第一格也沒有 poster）的元素 id，以逗號串起來；沒有就是空字串。
   * 給頁面放替代內容（例：標題影片被擋時 Hero.vue 顯示文字標題）。
   * 還在載（pending：排隊中、或 loadVideo 還沒等到第一格也還沒逾時）的不算：正常載入中只是晚一點出現，
   * 不跳替代內容；逾時或錯誤（iOS 低耗電擋自動播放等）才算
   */
  missingVideos(): string {
    let key = '';
    for (const rt of this.runtimes) {
      const r = this.resolved.get(rt.config.id);
      if (!r || r.cfg.sprite.kind !== 'video' || r.state.opacity <= 0.001) continue;
      if (this.pending.has(r.cfg.sprite.src) || this.sourceOf(r.cfg.sprite)) continue;
      key = key ? `${key},${rt.config.id}` : rt.config.id;
    }
    return key;
  }

  /** 下次 needsDraw 一定回 true（canvas 被重設尺寸、內容已清空時用） */
  invalidate() {
    this.drawnSig.length = 0;
  }

  /**
   * update 之後呼叫：畫面跟上次 draw 的一樣就回 false，呼叫端可以跳過 draw。
   * 比對的是「畫出來的樣子」而不是進度：舞台尺寸、背景色，以及每個看得到（透明度 > 0.001 且有東西可畫）的元素的
   * 畫什麼（素材或 poster）、格數／交叉淡化／抖動、量化後的位置縮放角度透明度（見 quantize）、圖層、clip 矩形、影片目前的影格。
   * 看不到的元素怎麼變都不重畫；捲動經過停格段（只有進度在變、畫面不變）也不重畫。
   * 影片的影格：播放中用 requestVideoFrameCallback 的 presentedFrames（24fps 影片在 60Hz 約 2.5 幀才換一格），
   * 暫停（scrub、停在某格）或拿不到時用 currentTime
   */
  needsDraw(stage: { w: number; h: number }, clips = false): boolean {
    const s = this.nextSig;
    s.length = 0;
    s.push(stage.w, stage.h, clips ? 1 : 0, sampleColor(this.config.background, this.progress));
    const now = performance.now();
    for (let i = 0; i < this.runtimes.length; i++) {
      const rt = this.runtimes[i]!;
      const r = this.resolved.get(rt.config.id);
      if (!r) {
        s.push(i, NaN); // 還沒 update 過：NaN 不等於自己，一定重畫
        continue;
      }
      const st = r.state;
      if (st.opacity <= 0.001 || !this.sourceOf(r.cfg.sprite)) continue;
      const poster = this.src.rect !== null;
      // 每個看得到的元素推一樣多的值、開頭是元素序號：不同的元素組合不會剛好拼成同一串
      s.push(
        i,
        poster ? 2 : 1,
        rt.frame,
        rt.next ?? -1,
        quantize(rt.mix ?? 0, 255),
        rt.jitterX,
        rt.jitterY,
        rt.jitterRot,
        quantize(st.x, 1e4),
        quantize(st.y, 1e4),
        quantize(st.scale, 1e4),
        quantize(st.rot, 100),
        quantize(st.opacity, 255),
        st.layer,
      );
      if (r.cfg.clip) {
        const c = this.clipFor(r.cfg.clip);
        if (c) s.push(quantize(c.x, 10), quantize(c.y, 10), quantize(c.w, 10), quantize(c.h, 10));
        else s.push(-1, -1, -1, -1);
      }
      // seeking：設 currentTime 時數值立刻變、畫面要等 seek 完成，完成那一刻只有 seeking 變（不重畫的話新的一格畫不出來）
      const v = poster ? undefined : this.src.strip!.video;
      if (v) s.push((v.paused ? undefined : presentedFrames(v, now)) ?? v.currentTime, v.seeking ? 1 : 0);
      else s.push(-1, -1);
    }
    const prev = this.drawnSig;
    let same = prev.length === s.length;
    for (let i = 0; same && i < s.length; i++) same = prev[i] === s[i];
    if (same) return false;
    // 回 true 就當呼叫端會畫：這組參數成為「上次畫的」
    this.drawnSig = s;
    this.nextSig = prev;
    return true;
  }

  private clipFor(clip: ClipConfig): Rect | null {
    const expand = clipExpand(clip, this.progress);
    if (expand === null) return null;
    const ref = this.resolved.get(clip.ref);
    if (!ref) return null;
    return clipRect(clip, cellRect(ref.cfg.sprite, ref.state, this.config.design), expand);
  }

  draw(ctx: CanvasRenderingContext2D, stage: { w: number; h: number }, debug: { clips?: boolean } = {}) {
    const { design } = this.config;
    const p = this.progress;
    ctx.save();
    ctx.fillStyle = sampleColor(this.config.background, p);
    ctx.fillRect(0, 0, stage.w, stage.h);
    const t = this.transform(stage);
    /** 設計畫布座標；contain 時放大的元素不能溢出設計畫布（cover 時設計畫布本來就蓋滿舞台，裁不到看得見的部分） */
    const enterDesign = () => {
      ctx.translate(t.offsetX, t.offsetY);
      ctx.scale(t.scale, t.scale);
      ctx.beginPath();
      ctx.rect(0, 0, design.w, design.h);
      ctx.clip();
    };

    // 繪製順序：原地更新圖層、原地排序（同圖層照設定順序）
    for (const o of this.order) o.layer = this.resolved.get(o.rt.config.id)?.state.layer ?? 0;
    this.order.sort(byLayer);
    for (const { rt } of this.order) {
      const r = this.resolved.get(rt.config.id);
      if (!r || r.state.opacity <= 0.001) continue;
      if (!this.sourceOf(r.cfg.sprite)) continue;
      const strip = this.src.strip!;
      /** 影片還沒第一格、改畫 poster 時：poster 在格子裡的位置 */
      const poster = this.src.rect;
      const { cellW, cellH, anchor = [0.5, 1] } = r.cfg.sprite;
      const clip = r.cfg.clip ? this.clipFor(r.cfg.clip) : null;

      const mix = rt.mix ?? 0;
      // 影片每幀內容都不同，不能快取合成結果
      const cacheKey = strip.video ? undefined : rt.config.id;
      // 記下這一幀真的畫出來的影片秒數（seek 中畫的是舊的一格、readyState < 2 什麼都不畫，都不算）
      const v = strip.video;
      if (v && !v.seeking && v.readyState >= 2) this.presented.set(v, v.currentTime);

      ctx.save();
      if (r.cfg.cover) {
        const s = stageCoverScale(r.cfg.sprite, stage, r.cfg.cover, r.cfg.containWidth) * r.state.scale;
        ctx.globalAlpha = r.state.opacity;
        ctx.translate(stage.w / 2, stage.h / 2);
        ctx.scale(s, s);
        const drawFrame = (frame: number) => {
          const { source, pr, sx } = frameSource(strip, frame, cellW);
          ctx.drawImage(source, sx, 0, cellW * pr, cellH * pr, -cellW / 2, -cellH / 2, cellW, cellH);
        };
        if (poster) {
          drawPoster(ctx, strip, poster, -cellW / 2, -cellH / 2, cellW, cellH);
        } else if (mix > 0 && r.state.opacity < 0.999) {
          this.composer.draw(ctx, this.blendLayers(strip, rt, cellW, cellH), -cellW / 2, -cellH / 2, cellW, cellH, undefined, cacheKey);
        } else {
          drawFrame(rt.frame);
          // 交叉淡化（元素不透明時）：來源不透明（cover 元素的規定），直接畫 A 再以 mix 疊 B 就是兩格的線性內插，
          // 不必經過暫存 canvas（滿版元素的暫存是整個舞台的裝置像素，每幀權重都變、快取不會命中）
          if (mix > 0) {
            ctx.globalAlpha = mix;
            drawFrame(rt.next ?? rt.frame);
          }
        }
        ctx.restore();
        continue;
      }
      enterDesign();
      const win = r.cfg.designFade?.window;
      if (win) {
        ctx.beginPath();
        ctx.rect(0, win[0] * design.h, design.w, (win[1] - win[0]) * design.h);
        ctx.clip();
      }
      if (clip) {
        ctx.beginPath();
        ctx.rect(clip.x, clip.y, clip.w, clip.h);
        if (debug.clips) {
          ctx.strokeStyle = 'rgba(0,200,255,0.9)';
          ctx.lineWidth = 2 / t.scale;
          ctx.stroke();
        }
        ctx.clip();
      }
      ctx.globalAlpha = r.state.opacity;
      if (r.cfg.matte) this.drawMatte(ctx, cellRect(r.cfg.sprite, r.state, design), sampleColor(this.config.background, p));
      ctx.translate(r.state.x * design.w + rt.jitterX, r.state.y * design.h + rt.jitterY);
      ctx.rotate(((r.state.rot + rt.jitterRot) * Math.PI) / 180);
      ctx.scale(r.state.scale, r.state.scale);
      const { source, pr, sx } = frameSource(strip, rt.frame, cellW);
      if (poster) {
        drawPoster(ctx, strip, poster, -anchor[0] * cellW, -anchor[1] * cellH, cellW, cellH);
      } else if (r.cfg.edgeMask || mix > 0) {
        // 交叉淡化或邊緣遮罩：先在暫存 canvas 合成（見 compose.ts）
        this.composer.draw(ctx, this.blendLayers(strip, rt, cellW, cellH), -anchor[0] * cellW, -anchor[1] * cellH, cellW, cellH, r.cfg.edgeMask, cacheKey);
      } else {
        ctx.drawImage(source, sx, 0, cellW * pr, cellH * pr, -anchor[0] * cellW, -anchor[1] * cellH, cellW, cellH);
      }
      ctx.restore();
      if (r.cfg.designFade) this.drawDesignFade(ctx, r.cfg.designFade, r.state.opacity, sampleColor(this.config.background, p), t);
    }
    ctx.restore();
    this.composer.sweep();
  }

  /** 交叉淡化的一或兩層（見 compose.ts）；寫進重複使用的陣列 */
  private blendLayers(strip: LoadedStrip, rt: ElementRuntime, cellW: number, cellH: number): ComposeLayer[] {
    const mix = rt.mix ?? 0;
    if (mix <= 0) {
      setLayer(this.one[0]!, strip, rt.frame, cellW, cellH, 1);
      return this.one;
    }
    setLayer(this.two[0]!, strip, rt.frame, cellW, cellH, 1 - mix);
    setLayer(this.two[1]!, strip, rt.next ?? rt.frame, cellW, cellH, mix);
    return this.two;
  }

  /**
   * 設計畫布上、格子以外的部分塗成底色（ElementConfig.matte），透明度跟元素一樣（呼叫端已設 globalAlpha）。
   * 洞往內縮 1px：格子邊常落在半個像素上，圖和底色各只畫到一半覆蓋率會透出下面的圖；
   * 用 matte 的元素（效果框）邊緣本來就是不透明的底色，蓋到 1px 看不出來。
   */
  private drawMatte(ctx: CanvasRenderingContext2D, cell: Rect, bg: string) {
    const { w, h } = this.config.design;
    const inset = 1;
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.rect(cell.x + inset, cell.y + inset, cell.w - inset * 2, cell.h - inset * 2);
    ctx.fillStyle = bg;
    ctx.fill('evenodd');
  }

  /**
   * 設計畫布上下緣的底色漸層（ElementConfig.designFade）。
   * 不套設計畫布的 clip、往外多塗幾 px：畫布邊常落在半個像素上，圖與漸層各只畫到一半覆蓋率，
   * 會留下一條 1px 的亮線；畫布外本來就只有底色，多塗不影響。
   * 有 grain 時改畫顆粒帶（Composer.fadeBand，依裝置像素尺寸快取）：帶固定在畫布／window 的邊上，不跟著圖平移
   */
  private drawDesignFade(
    ctx: CanvasRenderingContext2D,
    fade: NonNullable<ElementConfig['designFade']>,
    opacity: number,
    bg: string,
    t: CoverTransform,
  ) {
    const { w, h } = this.config.design;
    const [r, g, b] = hexToRgb(bg);
    const bleed = 4 / t.scale;
    const grain = fade.grain ?? 0;
    ctx.save();
    ctx.translate(t.offsetX, t.offsetY);
    ctx.scale(t.scale, t.scale);
    ctx.globalAlpha = opacity;
    /** 設計畫布 px → 裝置像素 */
    const tr = ctx.getTransform();
    const k = Math.hypot(tr.a, tr.b);
    /** edge：畫布邊的 y；inner：帶的內側 y */
    const band = (edge: number, inner: number, side: DesignFadeSide) => {
      const outer = inner > edge ? edge - bleed : edge + bleed;
      if (grain <= 0) {
        const grad = ctx.createLinearGradient(0, edge, 0, inner);
        for (const [s, a] of designFadeStops()) grad.addColorStop(s, `rgba(${r},${g},${b},${a})`);
        ctx.fillStyle = grad;
        ctx.fillRect(-bleed, Math.min(outer, inner), w + bleed * 2, Math.abs(inner - outer));
        return;
      }
      // 畫布外的 bleed 塗實色，往帶裡多蓋 1 裝置像素（帶靠邊那列本來就幾乎全是底色），接縫不會透出亮線
      const seam = inner > edge ? 1 / k : -1 / k;
      ctx.fillStyle = bg;
      ctx.fillRect(-bleed, Math.min(outer, edge + seam), w + bleed * 2, Math.abs(edge + seam - outer));
      const bandH = Math.abs(inner - edge);
      const img = this.composer.fadeBand(Math.round((w + bleed * 2) * k), Math.round(bandH * k), side, grain, bg);
      ctx.drawImage(img, -bleed, Math.min(edge, inner), w + bleed * 2, bandH);
    };
    const [w0, w1] = fade.window ?? [0, 1];
    const top = w0 * h;
    const bottom = w1 * h;
    if (fade.top) band(top, top + fade.top * (bottom - top), 'top');
    if (fade.bottom) band(bottom, bottom - fade.bottom * (bottom - top), 'bottom');
    ctx.restore();
  }

  /** 給除錯面板 */
  snapshot() {
    return this.runtimes.map((rt) => ({
      id: rt.config.id,
      mode: this.resolved.get(rt.config.id)?.cfg.frameMode ?? rt.config.frameMode,
      frame: rt.frame,
    }));
  }
}
