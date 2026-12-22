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
  const make = () =>
    new PaperScene({ design: { w: 100, h: 100 }, background: [{ p: 0, color: '#000' }], elements: [timed] }, new Map());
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
});
