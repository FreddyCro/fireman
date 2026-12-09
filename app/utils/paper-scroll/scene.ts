// 場景核心。update() 把進度與 dt 變成每個元素的「格數 + 繪製狀態」，
// draw() 依圖層排序後畫到 canvas。所有狀態都是進度的函數，往回捲自然可逆。
import { Composer } from './compose';
import { designFadeStops } from './edge-mask';
import { advanceTime, loopIndex, scrollBlend, scrollTargetRaw, stepToward } from './frame';
import { hexToRgb, sampleColor, sampleNumber, sampleStep } from './keyframes';
import { INITIAL_SEQUENCE, advanceSequence, sequenceOpacities, type SequenceState } from './sequence';
import type { ClipConfig, ElementConfig, SceneConfig, SpriteConfig } from './types';
import { applySequenceEvent, syncVideo, videoEnded } from './video';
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
}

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
}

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
      if (reduceMotion) return 0;
      const fps = sampleNumber(cfg.keyframes, 'fps', input.progress, cfg.fps ?? 8);
      rt.acc = advanceTime(rt.acc, input.dtMs, fps);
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
  const k = cfg.keyframes;
  return {
    x: sampleNumber(k, 'x', p, 0.5),
    y: sampleNumber(k, 'y', p, 0.5),
    scale: sampleNumber(k, 'scale', p, 1),
    rot: sampleNumber(k, 'rot', p, 0),
    opacity: sampleNumber(k, 'opacity', p, 1),
    layer: sampleStep(k, 'layer', p, 0),
  };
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

/** cover: 'stage' 元素的縮放：格子蓋滿舞台；'stage-contain' 整格放進舞台（CSS px） */
export function stageCoverScale(
  sprite: SpriteConfig,
  stage: { w: number; h: number },
  mode: NonNullable<ElementConfig['cover']> = 'stage',
): number {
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
  /** trigger 影片的 push 終點：捲過就當播完 */
  private pushEndOf: Map<string, number>;
  private composer = new Composer();

  constructor(
    readonly config: SceneConfig,
    private strips: Map<string, LoadedStrip>,
  ) {
    this.srcOf = new Map(config.elements.map((e) => [e.id, e.sprite.src]));
    this.pushEndOf = new Map(
      config.elements.flatMap((e) => (e.playback?.mode === 'trigger' && e.playback.push ? [[e.id, e.playback.push[1]]] : [])),
    );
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
      const state = drawStateOf(cfg, input.progress);
      const o = overrides?.get(rt.config.id);
      if (o !== undefined) state.opacity = o;
      if (cfg.afterSequence) state.opacity *= this.afterSequenceOpacity(cfg, input.nowMs ?? 0);
      this.resolved.set(rt.config.id, { cfg, state });
      const video = this.strips.get(cfg.sprite.src)?.video;
      if (video && cfg.playback) syncVideo(video, cfg.playback, input.progress, state.opacity > 0.001, this.reduceMotion);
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
        // 捲過 push 終點：影片已被快轉到結尾（還在載入的也一樣跳過），序列往下走
        if (input.progress >= (this.pushEndOf.get(id) ?? Infinity)) return true;
        const src = this.srcOf.get(id);
        if (src && this.pending.has(src)) return false;
        const v = this.videoOf(id);
        return !v || videoEnded(v, now - this.sequence.since);
      },
      reduceMotion: this.reduceMotion,
    });
    this.sequence = state;
    for (const ev of events) {
      const v = this.videoOf(ev.id);
      if (v) applySequenceEvent(v, ev.type);
    }
    return sequenceOpacities(cfg, state, now);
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

  /** 卸載時停掉影片 */
  dispose() {
    for (const s of this.strips.values()) s.video?.pause();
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

    const order = sortByLayer(
      this.runtimes.map((rt) => ({ rt, layer: this.resolved.get(rt.config.id)?.state.layer ?? 0 })),
    );
    for (const { rt } of order) {
      const r = this.resolved.get(rt.config.id);
      if (!r || r.state.opacity <= 0.001) continue;
      const strip = this.strips.get(r.cfg.sprite.src);
      if (!strip) continue;
      const { cellW, cellH, anchor = [0.5, 1] } = r.cfg.sprite;
      const clip = r.cfg.clip ? this.clipFor(r.cfg.clip) : null;

      const mix = rt.mix ?? 0;
      /** 交叉淡化的兩層（見 compose.ts） */
      const layer = (f: number, weight: number) => {
        const s = frameSource(strip, f, cellW);
        return { source: s.source, sx: s.sx, sy: 0, sw: cellW * s.pr, sh: cellH * s.pr, weight };
      };
      const blend = () => (mix > 0 ? [layer(rt.frame, 1 - mix), layer(rt.next ?? rt.frame, mix)] : [layer(rt.frame, 1)]);

      ctx.save();
      if (r.cfg.cover) {
        const s = stageCoverScale(r.cfg.sprite, stage, r.cfg.cover) * r.state.scale;
        ctx.globalAlpha = r.state.opacity;
        ctx.translate(stage.w / 2, stage.h / 2);
        ctx.scale(s, s);
        if (mix > 0) {
          this.composer.draw(ctx, blend(), -cellW / 2, -cellH / 2, cellW, cellH);
        } else {
          const { source, pr, sx } = frameSource(strip, rt.frame, cellW);
          ctx.drawImage(source, sx, 0, cellW * pr, cellH * pr, -cellW / 2, -cellH / 2, cellW, cellH);
        }
        ctx.restore();
        continue;
      }
      enterDesign();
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
      if (r.cfg.edgeMask || mix > 0) {
        // 交叉淡化或邊緣遮罩：先在暫存 canvas 合成（見 compose.ts）
        this.composer.draw(ctx, blend(), -anchor[0] * cellW, -anchor[1] * cellH, cellW, cellH, r.cfg.edgeMask);
      } else {
        ctx.drawImage(source, sx, 0, cellW * pr, cellH * pr, -anchor[0] * cellW, -anchor[1] * cellH, cellW, cellH);
      }
      ctx.restore();
      if (r.cfg.designFade) this.drawDesignFade(ctx, r.cfg.designFade, r.state.opacity, sampleColor(this.config.background, p), t);
    }
    ctx.restore();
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
    /** edge：畫布邊的 y；inner：帶的內側 y */
    const band = (edge: number, inner: number) => {
      const grad = ctx.createLinearGradient(0, edge, 0, inner);
      for (const [s, a] of designFadeStops()) grad.addColorStop(s, `rgba(${r},${g},${b},${a})`);
      ctx.fillStyle = grad;
      const outer = inner > edge ? edge - bleed : edge + bleed;
      ctx.fillRect(-bleed, Math.min(outer, inner), w + bleed * 2, Math.abs(inner - outer));
    };
    ctx.save();
    ctx.translate(t.offsetX, t.offsetY);
    ctx.scale(t.scale, t.scale);
    ctx.globalAlpha = opacity;
    if (fade.top) band(0, fade.top * h);
    if (fade.bottom) band(h, h - fade.bottom * h);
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
