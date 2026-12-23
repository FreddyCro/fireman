import { describe, expect, it } from 'vitest';
import {
  cellRect,
  stageCoverScale,
  clipExpand,
  clipRect,
  drawStateOf,
  nextFrame,
  resolveConfig,
  PaperScene,
  sortByLayer,
  type ElementRuntime,
} from '../app/utils/paper-scroll/scene';
import type { ElementConfig, SceneConfig } from '../app/utils/paper-scroll/types';
import { trackPresentedFrames } from '../app/utils/paper-scroll/video';

const sprite = { src: 'a.svg', frames: 4, cellW: 240, cellH: 320 };

const walker: ElementConfig = {
  id: 'walker',
  sprite,
  frameMode: 'scroll',
  pxPerFrame: 60,
  loop: 'repeat',
  triggers: [{ p: 0.3, set: { frameMode: 'hold', holdFrame: 2 } }],
  keyframes: [{ p: 0, x: 0.1, y: 0.8, layer: 2 }, { p: 0.3, x: 0.5, layer: 0 }],
};

const rt = (over: Partial<ElementRuntime> = {}): ElementRuntime => ({
  config: walker,
  acc: 0,
  phase: 0,
  raw: 0,
  frame: 0,
  jitterRot: 0,
  jitterX: 0,
  jitterY: 0,
  ...over,
});

describe('resolveConfig', () => {
  it('trigger 是進度的函數：到達後套用、退回去就還原', () => {
    expect(resolveConfig(walker, 0.2).frameMode).toBe('scroll');
    expect(resolveConfig(walker, 0.3).frameMode).toBe('hold');
    expect(resolveConfig(walker, 0.5).holdFrame).toBe(2);
    expect(resolveConfig(walker, 0.2).frameMode).toBe('scroll');
  });
  it('全域覆寫改 frameMode，但 hold 不受影響', () => {
    expect(resolveConfig(walker, 0.2, 'time').frameMode).toBe('time');
    expect(resolveConfig(walker, 0.5, 'time').frameMode).toBe('hold');
  });
});

describe('nextFrame', () => {
  it('scroll 模式：每 tick 最多走一格，追上後停在目標', () => {
    const r = rt();
    const cfg = resolveConfig(walker, 0.1);
    const input = { progress: 0.1, scrollPx: 190, dtMs: 16 }; // 目標 raw 3
    expect(nextFrame(r, cfg, input)).toBe(1);
    expect(nextFrame(r, cfg, input)).toBe(2);
    expect(nextFrame(r, cfg, input)).toBe(3);
    expect(nextFrame(r, cfg, input)).toBe(3);
  });
  it('hold 模式回固定格', () => {
    expect(nextFrame(rt(), resolveConfig(walker, 0.5), { progress: 0.5, scrollPx: 999, dtMs: 16 })).toBe(2);
  });
  it('time 模式：fps 關鍵幀生效；reduceMotion 時固定第 0 格', () => {
    const cfg: ElementConfig = {
      ...walker,
      frameMode: 'time',
      fps: 10,
      triggers: [],
      keyframes: [{ p: 0, fps: 10 }, { p: 1, fps: 0 }],
    };
    const r = rt({ config: cfg });
    expect(nextFrame(r, cfg, { progress: 0, scrollPx: 0, dtMs: 100 })).toBe(1); // 10fps × 0.1s
    expect(nextFrame(r, cfg, { progress: 0.5, scrollPx: 0, dtMs: 200 })).toBe(2); // 5fps × 0.2s
    expect(nextFrame(rt({ config: cfg, acc: 2.5 }), cfg, { progress: 0, scrollPx: 0, dtMs: 100 }, true)).toBe(0);
  });
});

describe('drawStateOf', () => {
  it('從關鍵幀取出繪製狀態，缺的用預設', () => {
    const s = drawStateOf(walker, 0.15);
    expect(s.x).toBeCloseTo(0.3);
    expect(s).toMatchObject({ y: 0.8, scale: 1, rot: 0, opacity: 1, layer: 2 });
  });
});

describe('clipExpand', () => {
  const clip = { ref: 'door', rect: [0, 0, 1, 1] as [number, number, number, number], from: 0.3, until: 0.6, fade: 0.08 };
  it('區間外不裁切（null）', () => {
    expect(clipExpand(clip, 0.2)).toBeNull();
    expect(clipExpand(clip, 0.6)).toBeNull();
  });
  it('區間內倍率 1，fade 段從 1 平滑放大到 4', () => {
    expect(clipExpand(clip, 0.5)).toBe(1);
    expect(clipExpand(clip, 0.56)).toBeCloseTo(2.5);
    expect(clipExpand(clip, 0.5999)).toBeCloseTo(4, 2);
  });
});

describe('cellRect / clipRect', () => {
  it('cellRect 以錨點與 scale 算出設計畫布上的格子矩形', () => {
    const r = cellRect(
      { ...sprite, anchor: [0.5, 1] },
      { x: 0.5, y: 0.8, scale: 2, rot: 0, opacity: 1, layer: 0 },
      { w: 1920, h: 1080 },
    );
    expect(r.x).toBeCloseTo(960 - 240);
    expect(r.y).toBeCloseTo(864 - 640);
    expect(r.w).toBeCloseTo(480);
    expect(r.h).toBeCloseTo(640);
  });
  it('clipRect 取子矩形後以中心放大', () => {
    const ref = { x: 100, y: 100, w: 200, h: 400 };
    const clip = { ref: 'door', rect: [0.25, 0, 0.5, 1] as [number, number, number, number] };
    expect(clipRect(clip, ref, 1)).toEqual({ x: 150, y: 100, w: 100, h: 400 });
    expect(clipRect(clip, ref, 2)).toEqual({ x: 100, y: -100, w: 200, h: 800 });
  });
});

describe('sortByLayer', () => {
  it('依 layer 升冪、同層保持原順序', () => {
    const out = sortByLayer([
      { id: 'a', layer: 2 },
      { id: 'b', layer: 0 },
      { id: 'c', layer: 2 },
      { id: 'd', layer: 1 },
    ]).map((e) => e.id);
    expect(out).toEqual(['b', 'd', 'a', 'c']);
  });
});

describe('PaperScene + sequence', () => {
  const vid = (id: string): ElementConfig => ({
    id,
    sprite: { src: `${id}.mp4`, kind: 'video', frames: 1, cellW: 10, cellH: 10 },
    frameMode: 'hold',
    holdFrame: 0,
    playback: { mode: 'trigger' },
    keyframes: [{ p: 0, x: 0.5, y: 0.5, opacity: 0 }],
  });
  const base: SceneConfig = {
    design: { w: 100, h: 100 },
    background: [{ p: 0, color: '#000' }],
    elements: [vid('a'), vid('b')],
  };

  it('沒有 sequence 時 opacity 完全照關鍵幀', () => {
    const s = new PaperScene(base, new Map());
    s.update({ progress: 0.9, scrollPx: 0, dtMs: 16, nowMs: 0 });
    expect(s.stateOf('a')?.opacity).toBe(0);
    expect(s.sequence.step).toBe(-1);
  });

  it('有 sequence 時覆寫 opacity；影片不存在視為播完，序列不會卡住', () => {
    const cfg: SceneConfig = { ...base, sequence: { steps: [{ trigger: 0.5, play: 'a', then: 'b' }], fade: 100 } };
    const s = new PaperScene(cfg, new Map());
    s.update({ progress: 0.6, scrollPx: 0, dtMs: 16, nowMs: 0 }); // 進區，playing
    expect(s.stateOf('a')?.opacity).toBe(1);
    s.update({ progress: 0.6, scrollPx: 0, dtMs: 16, nowMs: 16 }); // 無影片 → ended
    expect(s.sequence.phase).toBe('ended');
    s.update({ progress: 0.6, scrollPx: 0, dtMs: 16, nowMs: 216 }); // 淡化完成
    expect(s.stateOf('a')?.opacity).toBe(0);
    expect(s.stateOf('b')?.opacity).toBe(1);
  });

  it('afterSequence：序列最後一段播完前不顯示，播完後照關鍵幀', () => {
    const gated: ElementConfig = { ...vid('t'), playback: undefined, afterSequence: true, keyframes: [{ p: 0, x: 0.5, y: 0.5, opacity: 1 }] };
    const cfg: SceneConfig = { ...base, elements: [vid('a'), gated], sequence: { steps: [{ trigger: 0.5, play: 'a' }], fade: 0 } };
    const s = new PaperScene(cfg, new Map());
    s.update({ progress: 0.4, scrollPx: 0, dtMs: 16, nowMs: 0 });
    expect(s.stateOf('t')?.opacity).toBe(0);
    s.update({ progress: 0.6, scrollPx: 0, dtMs: 16, nowMs: 16 }); // 進區，playing
    expect(s.stateOf('t')?.opacity).toBe(0);
    s.update({ progress: 0.6, scrollPx: 0, dtMs: 16, nowMs: 32 }); // 無影片 → ended
    s.update({ progress: 0.6, scrollPx: 0, dtMs: 16, nowMs: 48 });
    expect(s.sequenceDone()).toBe(true);
    expect(s.stateOf('t')?.opacity).toBe(1);
  });

  it('afterSequenceFade：播完後等 delay 再依時間淡入', () => {
    const gated: ElementConfig = {
      ...vid('t'),
      playback: undefined,
      afterSequence: true,
      afterSequenceFade: { delayMs: 400, durationMs: 600 },
      keyframes: [{ p: 0, x: 0.5, y: 0.5, opacity: 1 }],
    };
    const cfg: SceneConfig = { ...base, elements: [vid('a'), gated], sequence: { steps: [{ trigger: 0.5, play: 'a' }], fade: 0 } };
    const s = new PaperScene(cfg, new Map());
    s.update({ progress: 0.6, scrollPx: 0, dtMs: 16, nowMs: 0 }); // 進區，playing
    s.update({ progress: 0.6, scrollPx: 0, dtMs: 16, nowMs: 100 }); // 無影片 → ended（since = 100）
    expect(s.sequenceDone()).toBe(true);
    s.update({ progress: 0.6, scrollPx: 0, dtMs: 16, nowMs: 400 });
    expect(s.stateOf('t')?.opacity).toBe(0);
    s.update({ progress: 0.6, scrollPx: 0, dtMs: 16, nowMs: 800 });
    expect(s.stateOf('t')?.opacity).toBeCloseTo(0.5);
    s.update({ progress: 0.6, scrollPx: 0, dtMs: 16, nowMs: 1200 });
    expect(s.stateOf('t')?.opacity).toBe(1);
  });
});

describe('PaperScene + sequence push', () => {
  it('捲過 push 終點，序列就把該段當播完（即使影片還在載入），afterSequence 元素才出現', () => {
    const a: ElementConfig = {
      id: 'a',
      sprite: { src: 'a.mp4', kind: 'video', frames: 1, cellW: 10, cellH: 10 },
      frameMode: 'hold',
      holdFrame: 0,
      playback: { mode: 'trigger', push: [0.5, 0.7] },
      keyframes: [{ p: 0, x: 0.5, y: 0.5, opacity: 0 }],
    };
    const t: ElementConfig = { ...a, id: 't', sprite: { ...a.sprite, src: 't.mp4' }, playback: undefined, afterSequence: true, keyframes: [{ p: 0, opacity: 1 }] };
    const s = new PaperScene({ design: { w: 100, h: 100 }, background: [{ p: 0, color: '#000' }], elements: [a, t], sequence: { steps: [{ trigger: 0.5, play: 'a' }], fade: 0 } }, new Map());
    s.pending.add('a.mp4');
    s.update({ progress: 0.6, scrollPx: 0, dtMs: 16, nowMs: 0 });
    s.update({ progress: 0.65, scrollPx: 0, dtMs: 16, nowMs: 16 });
    expect(s.sequenceDone()).toBe(false);
    expect(s.stateOf('t')?.opacity).toBe(0);
    s.update({ progress: 0.7, scrollPx: 0, dtMs: 16, nowMs: 32 });
    s.update({ progress: 0.7, scrollPx: 0, dtMs: 16, nowMs: 48 });
    expect(s.sequenceDone()).toBe(true);
    expect(s.stateOf('t')?.opacity).toBe(1);
  });
});

describe('PaperScene + sequence endAt', () => {
  // node 沒有 HTMLVideoElement：只做序列與 syncVideo 會碰到的欄位
  const fakeVideo = (duration: number) => {
    const v = {
      paused: true,
      ended: false,
      loop: true,
      currentTime: 0,
      duration,
      seeking: false,
      play: () => ((v.paused = false), Promise.resolve()),
      pause: () => (v.paused = true),
    };
    return v;
  };

  it('trigger 影片播過 endAt 就當播完，afterSequence 元素依時間淡入；捲動停著不動也一樣', () => {
    const a: ElementConfig = {
      id: 'a',
      sprite: { src: 'a.mp4', kind: 'video', frames: 1, cellW: 10, cellH: 10 },
      frameMode: 'hold',
      holdFrame: 0,
      playback: { mode: 'trigger', endAt: 4 },
      keyframes: [{ p: 0, x: 0.5, y: 0.5, opacity: 0 }],
    };
    // 標題：關鍵幀在觸發點起就是 1，出現與否只看序列；捲動一直停在 0.52，不必捲到哪裡才淡入
    const t: ElementConfig = {
      ...a,
      id: 't',
      sprite: { ...a.sprite, src: 't.mp4' },
      playback: undefined,
      afterSequence: true,
      afterSequenceFade: { delayMs: 0, durationMs: 400 },
      keyframes: [{ p: 0, opacity: 0 }, { p: 0.5, opacity: 1 }],
    };
    const v = fakeVideo(4.58);
    const strips = new Map([['a.mp4', { source: v as unknown as HTMLVideoElement, pixelRatio: 1, video: v as unknown as HTMLVideoElement }]]);
    const s = new PaperScene(
      { design: { w: 100, h: 100 }, background: [{ p: 0, color: '#000' }], elements: [a, t], sequence: { steps: [{ trigger: 0.5, play: 'a' }], fade: 0 } },
      strips,
    );
    const tick = (nowMs: number) => s.update({ progress: 0.52, scrollPx: 0, dtMs: 16, nowMs });
    tick(0); // 進區：play
    expect(v.paused).toBe(false);
    expect(v.loop).toBe(false);
    v.currentTime = 3.9;
    tick(3900);
    expect(s.sequenceDone()).toBe(false);
    expect(s.stateOf('a')?.opacity).toBe(1);
    expect(s.stateOf('t')?.opacity).toBe(0);
    v.currentTime = 4.02; // 播過 endAt（影片還沒到片尾 4.58）
    tick(4020);
    expect(s.sequenceDone()).toBe(true);
    expect(s.stateOf('a')?.opacity).toBe(0); // 最後一段、fade 0：直接切到背景
    tick(4220);
    expect(s.stateOf('t')?.opacity).toBeCloseTo(0.5);
    tick(4420);
    expect(s.stateOf('t')?.opacity).toBe(1);
  });
});

describe('stageCoverScale', () => {
  const landscape = { src: 'v.mp4', kind: 'video' as const, frames: 1, cellW: 1920, cellH: 1080 };

  it('桌機寬螢幕：寬度蓋滿', () => {
    expect(stageCoverScale(landscape, { w: 2560, h: 1080 })).toBeCloseTo(2560 / 1920);
  });

  it('手機直立：高度頂滿、左右裁', () => {
    const s = stageCoverScale(landscape, { w: 390, h: 844 });
    expect(s).toBeCloseTo(844 / 1080);
    expect(1920 * s).toBeGreaterThan(390);
  });

  it('stage-contain：整格放進舞台，橫式視窗放直式影片時高度頂滿、不超出', () => {
    const portrait = { src: 't.mp4', kind: 'video' as const, frames: 1, cellW: 1024, cellH: 1364 };
    const s = stageCoverScale(portrait, { w: 1172, h: 768 }, 'stage-contain');
    expect(s).toBeCloseTo(768 / 1364);
    expect(1024 * s).toBeLessThanOrEqual(1172);
  });

  describe('stage-contain + containWidth：只看舞台寬、寬度封頂，中間 keepH 高度留在舞台內', () => {
    const cw = { maxW: 1920, keepH: 0.6 };

    it('格子寬 = 舞台寬（不看舞台高，比 16:9 扁的舞台不會因此縮小）', () => {
      expect(1920 * stageCoverScale(landscape, { w: 1440, h: 760 }, 'stage-contain', cw)).toBeCloseTo(1440);
      expect(1920 * stageCoverScale(landscape, { w: 1280, h: 650 }, 'stage-contain', cw)).toBeCloseTo(1280);
    });

    it('舞台比 maxW 寬：寬度停在 maxW', () => {
      expect(1920 * stageCoverScale(landscape, { w: 2560, h: 1270 }, 'stage-contain', cw)).toBeCloseTo(1920);
    });

    it('舞台很扁：縮到格子中間 keepH 的高度剛好等於舞台高', () => {
      const s = stageCoverScale(landscape, { w: 1600, h: 400 }, 'stage-contain', cw);
      expect(1080 * 0.6 * s).toBeCloseTo(400);
    });

    it('cover: stage 不受 containWidth 影響', () => {
      expect(stageCoverScale(landscape, { w: 2560, h: 1080 }, 'stage', cw)).toBeCloseTo(2560 / 1920);
    });
  });
});

describe('PaperScene.needsDraw（靜止時不重畫）', () => {
  const timed: ElementConfig = {
    id: 'fire',
    sprite: { src: 'f.png', frames: 4, cellW: 10, cellH: 10 },
    frameMode: 'time',
    fps: 10,
    keyframes: [{ p: 0, x: 0.5, y: 0.5, opacity: 1 }, { p: 1, x: 0.5, y: 0.5, opacity: 0 }],
  };
  // 素材要在：看不到（沒有素材、透明度 0）的元素不影響畫面，不算進比對
  const make = () =>
    new PaperScene(
      { design: { w: 100, h: 100 }, background: [{ p: 0, color: '#000' }], elements: [timed] },
      new Map([['f.png', { source: {} as CanvasImageSource, pixelRatio: 1 }]]),
    );
  const stage = { w: 100, h: 100 };

  it('第一次一定畫；之後進度、格數都沒變就不畫', () => {
    const s = make();
    s.update({ progress: 0.2, scrollPx: 0, dtMs: 16 });
    expect(s.needsDraw(stage)).toBe(true);
    s.update({ progress: 0.2, scrollPx: 0, dtMs: 16 }); // 10fps：16ms 還沒換格
    expect(s.needsDraw(stage)).toBe(false);
  });

  it('time 模式換格、進度改變、舞台尺寸改變、invalidate 都要重畫', () => {
    const s = make();
    s.update({ progress: 0.2, scrollPx: 0, dtMs: 16 });
    s.needsDraw(stage);
    s.update({ progress: 0.2, scrollPx: 0, dtMs: 100 }); // 換到下一格
    expect(s.needsDraw(stage)).toBe(true);
    s.update({ progress: 0.3, scrollPx: 0, dtMs: 0 });
    expect(s.needsDraw(stage)).toBe(true);
    expect(s.needsDraw({ w: 200, h: 100 })).toBe(true);
    expect(s.needsDraw({ w: 200, h: 100 })).toBe(false);
    s.invalidate();
    expect(s.needsDraw({ w: 200, h: 100 })).toBe(true);
  });

  it('素材晚到（漸進載入）要重畫', () => {
    const strips = new Map();
    const s = new PaperScene({ design: { w: 100, h: 100 }, background: [{ p: 0, color: '#000' }], elements: [timed] }, strips);
    s.update({ progress: 0.2, scrollPx: 0, dtMs: 16 });
    s.needsDraw(stage);
    strips.set('f.png', { source: {} as CanvasImageSource, pixelRatio: 1 });
    expect(s.needsDraw(stage)).toBe(true);
  });

  it('影片時間在走（播放中或 seek 完成）要重畫', () => {
    const video = { currentTime: 0, readyState: 4, paused: false } as unknown as HTMLVideoElement;
    const strips = new Map([['f.png', { source: video, pixelRatio: 1, video }]]);
    const s = new PaperScene({ design: { w: 100, h: 100 }, background: [{ p: 0, color: '#000' }], elements: [{ ...timed, frameMode: 'hold' }] }, strips);
    s.update({ progress: 0.2, scrollPx: 0, dtMs: 16 });
    s.needsDraw(stage);
    expect(s.needsDraw(stage)).toBe(false);
    (video as { currentTime: number }).currentTime = 0.033;
    expect(s.needsDraw(stage)).toBe(true);
  });

  // 設 currentTime 時數值立刻變、畫面要等 seek 完成：seek 完成那一刻 currentTime 不變，只有 seeking 變
  it('seek 完成（seeking 由 true 變 false）要重畫，新的一格才畫得出來', () => {
    const video = { currentTime: 1, readyState: 4, paused: true, seeking: true } as unknown as HTMLVideoElement;
    const strips = new Map([['f.png', { source: video, pixelRatio: 1, video }]]);
    const s = new PaperScene({ design: { w: 100, h: 100 }, background: [{ p: 0, color: '#000' }], elements: [{ ...timed, frameMode: 'hold' }] }, strips);
    s.update({ progress: 0.2, scrollPx: 0, dtMs: 16 });
    s.needsDraw(stage);
    (video as { seeking: boolean }).seeking = false;
    expect(s.needsDraw(stage)).toBe(true);
  });

  // 比對畫面狀態而不是進度：停格段捲動、看不到的元素在變，畫面都一樣
  it('停格（hold、位置透明度不變）時只有進度在變：不重畫', () => {
    const hold: ElementConfig = { ...timed, frameMode: 'hold', keyframes: [{ p: 0, x: 0.5, y: 0.5, opacity: 1 }] };
    const s = new PaperScene(
      { design: { w: 100, h: 100 }, background: [{ p: 0, color: '#000' }], elements: [hold] },
      new Map([['f.png', { source: {} as CanvasImageSource, pixelRatio: 1 }]]),
    );
    s.update({ progress: 0.2, scrollPx: 0, dtMs: 16 });
    expect(s.needsDraw(stage)).toBe(true);
    for (const p of [0.21, 0.3, 0.5]) {
      s.update({ progress: p, scrollPx: 0, dtMs: 16 });
      expect(s.needsDraw(stage)).toBe(false);
    }
  });

  it('看不到的元素（透明度 0）怎麼變都不重畫；淡入那一刻要重畫', () => {
    const hidden: ElementConfig = {
      ...timed,
      id: 'hidden',
      sprite: { ...timed.sprite, src: 'h.png' },
      keyframes: [{ p: 0, x: 0.1, opacity: 0 }, { p: 0.5, x: 0.9, opacity: 0 }, { p: 0.6, opacity: 1 }],
    };
    const bg: ElementConfig = { ...timed, frameMode: 'hold', keyframes: [{ p: 0, x: 0.5, y: 0.5, opacity: 1 }] };
    const src = { source: {} as CanvasImageSource, pixelRatio: 1 };
    const s = new PaperScene(
      { design: { w: 100, h: 100 }, background: [{ p: 0, color: '#000' }], elements: [bg, hidden] },
      new Map([['f.png', src], ['h.png', src]]),
    );
    s.update({ progress: 0.1, scrollPx: 0, dtMs: 16 });
    s.needsDraw(stage);
    s.update({ progress: 0.4, scrollPx: 0, dtMs: 500 }); // hidden 換格、x 在動，但看不到
    expect(s.needsDraw(stage)).toBe(false);
    s.update({ progress: 0.55, scrollPx: 0, dtMs: 16 });
    expect(s.needsDraw(stage)).toBe(true);
  });

  it('位置的變化小於量化單位（設計畫布 1/10000）不重畫', () => {
    const slow: ElementConfig = { ...timed, frameMode: 'hold', keyframes: [{ p: 0, x: 0.5, y: 0.5 }, { p: 1, x: 0.50001, y: 0.5 }] };
    const s = new PaperScene(
      { design: { w: 100, h: 100 }, background: [{ p: 0, color: '#000' }], elements: [slow] },
      new Map([['f.png', { source: {} as CanvasImageSource, pixelRatio: 1 }]]),
    );
    s.update({ progress: 0, scrollPx: 0, dtMs: 16 });
    s.needsDraw(stage);
    s.update({ progress: 0.4, scrollPx: 0, dtMs: 16 });
    expect(s.needsDraw(stage)).toBe(false);
  });

  it('背景色改變要重畫', () => {
    const s = new PaperScene(
      { design: { w: 100, h: 100 }, background: [{ p: 0, color: '#000000' }, { p: 1, color: '#ffffff' }], elements: [] },
      new Map(),
    );
    s.update({ progress: 0.2, scrollPx: 0, dtMs: 16 });
    s.needsDraw(stage);
    s.update({ progress: 0.6, scrollPx: 0, dtMs: 16 });
    expect(s.needsDraw(stage)).toBe(true);
  });

  it('播放中的影片：有 presentedFrames（rVFC）時看影格數，currentTime 在走但沒換格就不重畫', () => {
    let rvfc: ((now: number, meta: { presentedFrames: number }) => void) | undefined;
    const video = {
      currentTime: 0,
      readyState: 4,
      paused: false,
      seeking: false,
      requestVideoFrameCallback: (cb: typeof rvfc) => ((rvfc = cb), 1),
    } as unknown as HTMLVideoElement;
    trackPresentedFrames(video);
    rvfc!(0, { presentedFrames: 10 });
    const strips = new Map([['f.png', { source: video, pixelRatio: 1, video }]]);
    const s = new PaperScene({ design: { w: 100, h: 100 }, background: [{ p: 0, color: '#000' }], elements: [{ ...timed, frameMode: 'hold' }] }, strips);
    s.update({ progress: 0.2, scrollPx: 0, dtMs: 16 });
    s.needsDraw(stage);
    (video as { currentTime: number }).currentTime = 0.016; // 60Hz 的一幀，24fps 影片還沒換格
    expect(s.needsDraw(stage)).toBe(false);
    rvfc!(0, { presentedFrames: 11 });
    expect(s.needsDraw(stage)).toBe(true);
  });
});

describe('PaperScene 影片 poster（影片還沒第一格）', () => {
  const el: ElementConfig = {
    id: 'v',
    sprite: { src: 'v.mp4', kind: 'video', frames: 1, cellW: 100, cellH: 200, poster: { src: 'p.jpg', rect: [0.25, 0.5, 0.5, 0.25] } },
    frameMode: 'hold',
    cover: 'stage',
    keyframes: [{ p: 0, opacity: 1 }],
  };
  const stage = { w: 100, h: 200 };
  const recCtx = () => {
    const calls: unknown[][] = [];
    const ctx = new Proxy({ getTransform: () => ({ a: 1, b: 0 }) } as Record<string, unknown>, {
      get: (t, k) => (k in t ? t[k] : k === 'drawImage' ? (...a: unknown[]) => calls.push(a) : () => {}),
      set: () => true,
    }) as unknown as CanvasRenderingContext2D;
    return { ctx, calls };
  };

  it('影片 readyState < 2 時畫 poster（在格子的 rect 位置），到了改畫影片並重畫；missingVideos 是空的', () => {
    const video = { readyState: 0, paused: true, seeking: false, currentTime: 0 } as unknown as HTMLVideoElement;
    const poster = { source: { tag: 'poster' } as unknown as CanvasImageSource, pixelRatio: 1 };
    const s = new PaperScene(
      { design: { w: 100, h: 200 }, background: [{ p: 0, color: '#000' }], elements: [el] },
      new Map([['v.mp4', { source: video, pixelRatio: 1, video }]]),
      new Map([['v.mp4', poster]]),
    );
    s.update({ progress: 0, scrollPx: 0, dtMs: 16 });
    expect(s.missingVideos()).toBe('');
    expect(s.needsDraw(stage)).toBe(true);
    const a = recCtx();
    s.draw(a.ctx, stage);
    // 格子以中心為原點（cover）：左上 (-50, -100)，rect → x = -50 + 0.25×100、y = -100 + 0.5×200、w 50、h 50
    expect(a.calls).toEqual([[poster.source, -25, 0, 50, 50]]);
    expect(s.needsDraw(stage)).toBe(false);
    (video as { readyState: number }).readyState = 2;
    expect(s.needsDraw(stage)).toBe(true);
    const b = recCtx();
    s.draw(b.ctx, stage);
    expect(b.calls[0]?.[0]).toBe(video);
  });

  it('沒有 poster 又沒有第一格：不畫，missingVideos 列出它（頁面放替代內容）', () => {
    const video = { readyState: 1, paused: true, seeking: false, currentTime: 0 } as unknown as HTMLVideoElement;
    const s = new PaperScene(
      { design: { w: 100, h: 200 }, background: [{ p: 0, color: '#000' }], elements: [{ ...el, sprite: { ...el.sprite, poster: undefined } }] },
      new Map([['v.mp4', { source: video, pixelRatio: 1, video }]]),
    );
    s.update({ progress: 0, scrollPx: 0, dtMs: 16 });
    expect(s.missingVideos()).toBe('v');
    const a = recCtx();
    s.draw(a.ctx, stage);
    expect(a.calls).toEqual([]);
  });

  it('還在載（pending、還沒逾時）不算 missing：只有真的載不到（逾時、被擋）才放替代內容（1223 Pad 快捲到標題時跳出文字）', () => {
    const s = new PaperScene(
      { design: { w: 100, h: 200 }, background: [{ p: 0, color: '#000' }], elements: [{ ...el, sprite: { ...el.sprite, poster: undefined } }] },
      new Map(),
    );
    s.pending.add('v.mp4');
    s.update({ progress: 0, scrollPx: 0, dtMs: 16 });
    expect(s.missingVideos()).toBe('');
    s.pending.delete('v.mp4');
    expect(s.missingVideos()).toBe('v');
  });

  it('還沒載到（strips 裡沒有）時 poster 照樣畫', () => {
    const poster = { source: {} as CanvasImageSource, pixelRatio: 1 };
    const s = new PaperScene({ design: { w: 100, h: 200 }, background: [{ p: 0, color: '#000' }], elements: [el] }, new Map(), new Map([['v.mp4', poster]]));
    s.update({ progress: 0, scrollPx: 0, dtMs: 16 });
    const a = recCtx();
    s.draw(a.ctx, stage);
    expect(a.calls).toHaveLength(1);
  });
});

/** node 沒有 canvas：draw() 只需要這些方法（全部 no-op） */
const fakeCtx = () =>
  new Proxy({ getTransform: () => ({ a: 1, b: 0 }) } as Record<string, unknown>, {
    get: (t, k) => (k in t ? t[k] : () => {}),
    set: () => true,
  }) as unknown as CanvasRenderingContext2D;

describe('PaperScene + push 加速播（pushRate）', () => {
  // 只做序列、syncVideo、draw 會碰到的欄位；設 currentTime 就進入 seeking，由測試把 seeking 設回 false 當作 seek 完成
  const fakeVideo = (duration: number) => {
    let time = 0;
    const v = {
      paused: true,
      ended: false,
      loop: true,
      get currentTime() {
        return time;
      },
      set currentTime(x: number) {
        time = x;
        v.seeking = true;
      },
      duration,
      seeking: false,
      readyState: 4,
      playbackRate: 1,
      play: () => ((v.paused = false), Promise.resolve()),
      pause: () => (v.paused = true),
    };
    return v;
  };
  const a: ElementConfig = {
    id: 'a',
    sprite: { src: 'a.mp4', kind: 'video', frames: 1, cellW: 10, cellH: 10 },
    frameMode: 'hold',
    holdFrame: 0,
    cover: 'stage',
    playback: { mode: 'trigger', push: [0.5, 0.7], pushRate: { max: 4, catchUpS: 0.5 } },
    keyframes: [{ p: 0, x: 0.5, y: 0.5, opacity: 0 }],
  };
  const t: ElementConfig = { ...a, id: 't', sprite: { ...a.sprite, src: 't.mp4' }, playback: undefined, afterSequence: true, keyframes: [{ p: 0, opacity: 1 }] };
  const make = () => {
    const v = fakeVideo(3);
    const strips = new Map([['a.mp4', { source: v as unknown as HTMLVideoElement, pixelRatio: 1, video: v as unknown as HTMLVideoElement }]]);
    const s = new PaperScene(
      { design: { w: 100, h: 100 }, background: [{ p: 0, color: '#000' }], elements: [a, t], sequence: { steps: [{ trigger: 0.5, play: 'a' }], fade: 0 } },
      strips,
    );
    const ctx = fakeCtx();
    const stage = { w: 100, h: 100 };
    const frame = (progress: number, nowMs: number) => {
      s.update({ progress, scrollPx: 0, dtMs: 16, nowMs });
      if (s.needsDraw(stage)) s.draw(ctx, stage);
    };
    return { s, v, frame };
  };

  it('push 區間內落後捲動：調快倍率、不 seek', () => {
    const { s, v, frame } = make();
    frame(0.5, 0); // 進區：play
    v.currentTime = 0.1;
    frame(0.65, 16);
    expect(v.playbackRate).toBeGreaterThan(1);
    expect(v.currentTime).toBe(0.1);
    expect(s.sequenceDone()).toBe(false);
  });

  it('捲過 push 終點：seek 到結尾，等那一格真的畫出來（seek 完成後的 draw）才當播完、交給 afterSequence', () => {
    const { s, v, frame } = make();
    frame(0.5, 0);
    v.currentTime = 1;
    v.seeking = false;
    frame(0.75, 16); // 捲過終點：seek 到結尾
    expect(v.currentTime).toBeCloseTo(3 - 1 / 30);
    expect(v.seeking).toBe(true);
    frame(0.75, 32); // seek 中：畫的還是舊的一格
    expect(s.sequenceDone()).toBe(false);
    expect(s.stateOf('a')?.opacity).toBe(1);
    v.seeking = false;
    frame(0.75, 48); // seek 完成：這一幀把結尾那格畫出來
    expect(s.sequenceDone()).toBe(false);
    expect(s.stateOf('a')?.opacity).toBe(1);
    frame(0.75, 64); // 畫過了：當播完，收掉 a、t 出現
    expect(s.sequenceDone()).toBe(true);
    expect(s.stateOf('a')?.opacity).toBe(0);
    expect(s.stateOf('t')?.opacity).toBe(1);
  });

  it('seek 一直沒完成（解碼卡住）：捲過終點 1 秒後仍當播完，序列不會卡住', () => {
    const { s, v, frame } = make();
    frame(0.5, 0);
    frame(0.75, 16); // seek 到結尾，之後一直沒完成
    frame(0.75, 600);
    expect(s.sequenceDone()).toBe(false);
    frame(0.75, 1100);
    expect(s.sequenceDone()).toBe(true);
  });

  it('還在載入就捲過終點：照舊直接跳過', () => {
    const { s, frame } = make();
    s.pending.add('a.mp4');
    frame(0.5, 0);
    frame(0.75, 16);
    frame(0.75, 32);
    expect(s.sequenceDone()).toBe(true);
  });

  it('捲回觸發點前再重來：上一輪畫過的結尾不算數，要重新等', () => {
    const { s, v, frame } = make();
    frame(0.5, 0);
    v.seeking = false;
    frame(0.75, 16); // seek 到結尾
    v.seeking = false;
    frame(0.75, 32); // 畫出結尾
    frame(0.75, 48);
    expect(s.sequenceDone()).toBe(true);
    frame(0.4, 64); // 捲回：reset
    expect(v.currentTime).toBe(0);
    frame(0.75, 80); // 一次跳過終點：play，currentTime 0
    frame(0.75, 96); // seek 到結尾（seek 中）
    frame(0.75, 112);
    expect(s.sequenceDone()).toBe(false);
  });
});

describe('PaperScene + 限速 scrub（minDurationS）與完整顯示時間（afterSequenceFade.holdMs）', () => {
  const fakeVideo = () => ({ paused: true, currentTime: 0, duration: 6.1, seeking: false, readyState: 4, pause() {} });
  const gate: ElementConfig = {
    id: 'g',
    sprite: { src: 'g.mp4', kind: 'video', frames: 1, cellW: 10, cellH: 10 },
    frameMode: 'hold',
    holdFrame: 0,
    playback: { mode: 'trigger' },
    keyframes: [{ p: 0, opacity: 0 }],
  };
  const title: ElementConfig = {
    id: 't',
    sprite: { src: 't.mp4', kind: 'video', frames: 1, cellW: 10, cellH: 10 },
    frameMode: 'hold',
    holdFrame: 0,
    playback: { mode: 'scroll', range: [0.6, 0.8], minDurationS: 1.5 },
    afterSequence: true,
    afterSequenceFade: { delayMs: 0, durationMs: 200, holdMs: 500 },
    keyframes: [{ p: 0, opacity: 1 }],
  };
  const make = () => {
    const v = fakeVideo();
    const strips = new Map([['t.mp4', { source: v as unknown as HTMLVideoElement, pixelRatio: 1, video: v as unknown as HTMLVideoElement }]]);
    const s = new PaperScene(
      { design: { w: 100, h: 100 }, background: [{ p: 0, color: '#000' }], elements: [gate, title], sequence: { steps: [{ trigger: 0.5, play: 'g' }], fade: 0 } },
      strips,
    );
    return { s, v, tick: (progress: number, nowMs: number, dtMs = 16) => s.update({ progress, scrollPx: 0, dtMs, nowMs }) };
  };
  const end = 6.1 - 1 / 30;

  it('捲到 scrub 區間也要等「淡入完成 + holdMs」才開始：完整的字至少停 holdMs', () => {
    const { s, v, tick } = make();
    tick(0.5, 0); // 進區（g 不存在 → 下一幀播完）
    tick(0.7, 16); // 播完（since = 16），已捲到 scrub 區間中段
    expect(s.sequenceDone()).toBe(true);
    tick(0.7, 216); // 淡入完成
    expect(s.stateOf('t')?.opacity).toBe(1);
    tick(0.7, 700); // 淡入完成後 484ms：還停在第一格
    expect(v.currentTime).toBe(0);
    tick(0.7, 732); // 516ms：開始
    expect(v.currentTime).toBeGreaterThan(0);
  });

  it('開始後往前限速：捲到底也要 minDurationS 秒才播完；往回直接跟上', () => {
    const { v, tick } = make();
    tick(0.5, 0);
    tick(0.9, 16); // 一次捲過整段
    let now = 16;
    while (now < 700) tick(0.9, (now += 16)); // 淡入 200 + 停 500（閘門 716 才開）
    expect(v.currentTime).toBe(0);
    const start = now;
    while (v.currentTime < end - 1e-6 && now < start + 3000) tick(0.9, (now += 16));
    expect(now - start).toBeGreaterThanOrEqual(1500);
    expect(now - start).toBeLessThan(1600);
    tick(0.65, (now += 16)); // 往回：直接倒到 25%
    expect(v.currentTime).toBeCloseTo(0.25 * end);
  });

  it('捲得慢：完全跟著捲動（1:1）', () => {
    const { v, tick } = make();
    tick(0.5, 0);
    tick(0.55, 16);
    let now = 16;
    while (now < 800) tick(0.55, (now += 16)); // 停在 scrub 前，閘門早就開了
    for (let p = 0.6; p <= 0.7; p += 0.001) tick(p, (now += 16)); // 每幀前進 0.5%（限速每幀約 1%）
    expect(v.currentTime).toBeCloseTo(0.5 * end, 1);
  });

  it('捲回、跳轉造成的「已播完」（since = -Infinity）不必等：直接綁捲動', () => {
    const { s, v, tick } = make();
    s.reduceMotion = true; // 進區直接當播完
    tick(0.7, 0);
    expect(s.sequenceDone()).toBe(true);
    tick(0.7, 16, 2000); // 限速仍在：一幀 2 秒，夠跑完 0 → 50%
    expect(v.currentTime).toBeCloseTo(0.5 * end);
  });
});

describe('PaperScene 影片生命週期', () => {
  const fakeVideo = () => {
    const v = {
      paused: false,
      src: 'x.mp4',
      pause: () => (v.paused = true),
      removeAttribute: (name: string) => name === 'src' && (v.src = ''),
      load: () => {},
    };
    return v;
  };
  const el = (id: string, mode: 'loop' | 'trigger'): ElementConfig => ({
    id,
    sprite: { src: `${id}.mp4`, kind: 'video', frames: 1, cellW: 10, cellH: 10 },
    frameMode: 'hold',
    playback: mode === 'loop' ? { mode: 'loop' } : { mode: 'trigger' },
    keyframes: [{ p: 0, opacity: 1 }],
  });

  it('pauseLoops 只停 loop 影片（離開畫面時 tick 不跑，syncVideo 停不到它），trigger 影片不碰', () => {
    const loop = fakeVideo();
    const trig = fakeVideo();
    const strips = new Map([
      ['loop.mp4', { source: loop as unknown as HTMLVideoElement, pixelRatio: 1, video: loop as unknown as HTMLVideoElement }],
      ['trig.mp4', { source: trig as unknown as HTMLVideoElement, pixelRatio: 1, video: trig as unknown as HTMLVideoElement }],
    ]);
    const s = new PaperScene({ design: { w: 100, h: 100 }, background: [{ p: 0, color: '#000' }], elements: [el('loop', 'loop'), el('trig', 'trigger')] }, strips);
    s.pauseLoops();
    expect(loop.paused).toBe(true);
    expect(trig.paused).toBe(false);
  });

  it('dispose 停掉並拿掉 src，不再背景緩衝', () => {
    const v = fakeVideo();
    const strips = new Map([['loop.mp4', { source: v as unknown as HTMLVideoElement, pixelRatio: 1, video: v as unknown as HTMLVideoElement }]]);
    new PaperScene({ design: { w: 100, h: 100 }, background: [{ p: 0, color: '#000' }], elements: [el('loop', 'loop')] }, strips).dispose();
    expect(v.paused).toBe(true);
    expect(v.src).toBe('');
  });

  it('suspendVideos 停掉、拿掉 src；resumeVideos 用 strip.url 載回，同一支不重複釋放', () => {
    let loads = 0;
    const v = Object.assign(fakeVideo(), { play: () => Promise.resolve(), load: () => void loads++ });
    const strips = new Map([['loop.mp4', { source: v as unknown as HTMLVideoElement, pixelRatio: 1, video: v as unknown as HTMLVideoElement, url: '/x/loop.mp4' }]]);
    const s = new PaperScene({ design: { w: 100, h: 100 }, background: [{ p: 0, color: '#000' }], elements: [el('loop', 'loop')] }, strips);
    s.suspendVideos();
    s.suspendVideos();
    expect(v.paused).toBe(true);
    expect(v.src).toBe('');
    expect(loads).toBe(1);
    s.resumeVideos();
    expect(v.src).toBe('/x/loop.mp4');
  });
});
