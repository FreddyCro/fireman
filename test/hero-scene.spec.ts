// Hero「消防員之死」，原為 fire-story POC 的 C 版（paced）。設計見 architecture/archive/2026-10-22-fire-story-paced-design.md
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import str from '../app/locales/zh/section-hero.json';
import { loadingGate } from '../app/utils/paper-scroll/assets';
import { webpOf } from '../app/utils/webp';
import {
  C4_3_FLARE_FROM_S,
  C4_POSTER,
  C4_POSTER_RECT,
  HERO_C4_3_PUSH,
  HERO_FAST,
  HERO_FIRST_IMAGE,
  HERO_SCROLL,
  HERO_SEQUENCE,
  HERO_TEXT,
  HERO_TITLE_DISSOLVE_MIN_S,
  HERO_TITLE_SCRUB,
  HERO_TRACK_VH,
  TITLE_AFTER_C4,
  heroScene,
  scrollT,
} from '../app/utils/01.hero/scene';
import type { Device } from '../app/utils/get-device';
import { PUSH_END_TIMEOUT_MS, PaperScene } from '../app/utils/paper-scroll/scene';
import { scrubTime } from '../app/utils/paper-scroll/video';
import { readMp4 } from './helpers/mp4';

const devices: Device[] = ['pc', 'pad', 'mob'];
/** 只有 C4 依載具不同，其餘測試用 mob 版即可 */
const scene = heroScene('mob');

/** p → vh，取到 0.001vh 免得浮點誤差讓 ≥ 比較失敗 */
const vh = (p: number) => Math.round(p * (HERO_TRACK_VH - 100) * 1000) / 1000;

const seq = HERO_SEQUENCE;
const [t1, t3] = seq.steps.map((s) => s.trigger) as [number, number];

/** 所有文字（淡入淡出＋向上滾動＋標題影片）可能在畫面上的區間 */
const textRanges: [string, number, number][] = [
  ...Object.entries(HERO_TEXT).map(([cue, r]) => [cue, r.in[0], r.out[1]] as [string, number, number]),
  ...Object.entries(HERO_SCROLL).map(([cue, [a, b]]) => [cue, a, b] as [string, number, number]),
  // 標題不看捲動位置淡入，等 4-3 播完；4-3 在 T3 才觸發，所以最早在 T3 之後出現，到粉末化結束
  ['title', t3, HERO_TITLE_SCRUB[1]],
];

describe('hero 場景設定', () => {
  it.each(scene.elements)('$id 的素材存在', (el) => {
    expect(existsSync(resolve(__dirname, '../public', `.${el.sprite.src}`))).toBe(true);
  });

  it('第一張窗戶圖是唯一的 priority 素材（先載完就開始畫），且就是 preload 的那張', () => {
    const first = scene.elements.filter((e) => e.sprite.priority);
    expect(first.map((e) => e.id)).toEqual(['1-1']);
    expect(first[0]!.sprite.src).toBe(HERO_FIRST_IMAGE);
  });

  it.each(scene.elements)('$id 的關鍵幀依 p 排序且在 0～1', (el) => {
    const ps = el.keyframes.map((k) => k.p);
    expect(ps).toEqual([...ps].sort((a, b) => a - b));
    ps.forEach((p) => expect(p).toBeGreaterThanOrEqual(0));
    ps.forEach((p) => expect(p).toBeLessThanOrEqual(1));
  });

  it('影片元素都有 playback，圖片沒有', () => {
    for (const el of scene.elements) expect(!!el.playback).toBe(el.sprite.kind === 'video');
  });

  // 設計師回饋（2026-10-19）：只有 2-1 保留滾動放大，其他原尺寸切換
  it('只有 2-1 有縮放', () => {
    for (const el of scene.elements) {
      const zooms = el.keyframes.some((k) => k.scale !== undefined && k.scale !== 1);
      expect(zooms, el.id).toBe(el.id === '2-1');
    }
  });
});

describe('hero 觸發點落在沒有文字的空檔', () => {
  const visibleAt = (p: number) => textRanges.filter(([, a, b]) => p > a && p < b).map(([cue]) => cue);

  it.each([
    ['T1', t1],
    ['T3', t3],
  ])('%s 時沒有文字在畫面上', (_n, t) => {
    expect(visibleAt(t)).toEqual([]);
  });

  it('說明文字（名單開頭）在 4-1 開始播後至少 80vh 才進場', () => {
    expect(vh(HERO_SCROLL.roll[0]) - vh(t1)).toBeGreaterThanOrEqual(80);
  });

  it('捲得快時 4-1 被快轉，說明文字進場前一定播完（文字等 4-1 播完才顯示，不會晚出現在畫面中間）', () => {
    const el = scene.elements.find((e) => e.id === '4-1')!;
    const push = el.playback?.mode === 'trigger' ? el.playback.push : undefined;
    expect(push?.[0]).toBeCloseTo(t1);
    expect(push?.[1]).toBeLessThanOrEqual(HERO_SCROLL.roll[0]);
  });
});

describe('hero 區段比影片長', () => {
  it('區 0（4-1 → 4-2 → 名單）至少 360vh，參考紐時 6 秒影片配約 3.6 個畫面高', () => {
    expect(vh(t3) - vh(t1)).toBeGreaterThanOrEqual(360);
  });

  it('名單（說明文字 + 27 名 + 人名）結束於第二個觸發點', () => {
    expect(HERO_SCROLL.roll[1]).toBe(t3);
  });

  // 設計師回饋（1203）刪掉教訓文字卡，標題接在 4-3 後面；標題在 4-3 播完就淡入，先停在第一格（完整的字）一段才開始粉末化
  it('4-3 觸發後至少 60vh 標題才開始粉末化', () => {
    expect(vh(HERO_TITLE_SCRUB[0]) - vh(t3)).toBeGreaterThanOrEqual(60);
  });

  it('標題在跑道結束前退場完畢', () => {
    expect(HERO_TITLE_SCRUB[1]).toBeLessThanOrEqual(1);
  });
});

describe('hero 序列', () => {
  it('影片之間硬切：4-1 播完接 4-2，再觸發 4-3', () => {
    expect(seq.fade).toBe(0);
    expect(seq.steps.map(({ play, then }) => ({ play, then }))).toEqual([
      { play: '4-1', then: '4-2' },
      { play: '4-3', then: undefined },
    ]);
  });

  it('4-1 淡入完成處就是第一個觸發點', () => {
    const el = scene.elements.find((e) => e.id === '4-1')!;
    expect(el.keyframes.find((k) => k.opacity === 1)!.p).toBe(t1);
  });
});

describe('hero 文案', () => {
  it('殉職名單筆數與「27名」一致', () => {
    expect(str.roll.names).toHaveLength(Number.parseInt(str.count[0]!));
  });
});

describe('hero 3-6v 捲動影片（設計師測試）', () => {
  const el = scene.elements.find((e) => e.id === '3-6v')!;

  it('綁捲動 scrub，播到最後一格就硬切消失（之後是黑底，再到第一個觸發點）', () => {
    expect(el.cover).toBe('stage');
    expect(el.playback?.mode).toBe('scroll');
    const range = el.playback!.mode === 'scroll' ? el.playback!.range : [0, 0];
    expect(vh(range[1]) - vh(range[0])).toBe(150);
    expect(el.keyframes.find((k) => k.p >= range[1] && k.opacity === 0)?.p).toBe(range[1]);
    expect(range[1]).toBeLessThan(t1);
  });

  // 設計師回饋（1223 Loading 列）「PAD 海浪動畫還沒載入會一片黑」：3-6v 捲到 VIDEO_LOAD_FROM 才開始載（Pad／PC 6.9MB），
  // 捲得快時到 V0 還沒載到、或 seek 到還沒緩衝的位置（readyState < 2，drawImage 什麼都不畫），整段 scrub 只剩黑底。
  // 3-6 與影片首格構圖相同：墊在 3-6v 下面撐到 V1 一起硬切，影片沒到時看到靜態的 3-6，到了就蓋過去
  it('3-6 靜態圖同樣 cover 舞台，墊在 3-6v 下面（圖層較低）到 3-6v 播完才一起硬切消失', () => {
    const still = scene.elements.find((e) => e.id === '3-6')!;
    expect(still.cover).toBe('stage');
    const [v0, v1] = el.playback!.mode === 'scroll' ? el.playback!.range : [0, 0];
    expect(still.keyframes[0]!.layer!).toBeLessThan(el.keyframes[0]!.layer!);
    const opacityAt = (p: number) => still.keyframes.filter((k) => k.opacity !== undefined && k.p <= p).at(-1)?.opacity;
    expect(opacityAt(v0)).toBe(1);
    expect(opacityAt((v0 + v1) / 2)).toBe(1);
    expect(opacityAt(v1)).toBe(0);
    expect(el.keyframes.find((k) => k.p === v0)?.opacity).toBe(1);
  });

  it('scrub 區間內沒有文字', () => {
    const [a, b] = el.playback!.mode === 'scroll' ? el.playback!.range : [0, 0];
    for (const [cue, i, o] of textRanges) expect(o <= a || i >= b, cue).toBe(true);
  });
});

describe('hero 文字動態只有兩種（設計師回饋 FEEDBACK_1 hero-2）', () => {
  it('「然而最後…」在 3-6v 播完後、4-1 之前的黑底原地淡入淡出（此時沒有任何影片或圖片可見）', () => {
    const v36 = scene.elements.find((e) => e.id === '3-6v')!;
    const v1 = v36.playback!.mode === 'scroll' ? v36.playback!.range[1] : 0;
    const { in: [a], out: [, d] } = HERO_TEXT.lastWords;
    expect(a).toBeGreaterThanOrEqual(v1);
    expect(d).toBeLessThanOrEqual(t1);
    // 黑底：這段期間每個元素最後一個生效的 opacity 關鍵幀都是 0（4-1 之後的影片由序列控制，此時還沒觸發）
    for (const el of scene.elements) {
      const last = el.keyframes.filter((k) => k.opacity !== undefined && k.p <= a).at(-1);
      expect(last?.opacity ?? 0, el.id).toBe(0);
    }
  });

  it('向上滾動的文字之間不重疊', () => {
    const rs = Object.values(HERO_SCROLL).sort((x, y) => x[0] - y[0]);
    for (let i = 1; i < rs.length; i++) expect(rs[i]![0]).toBeGreaterThanOrEqual(rs[i - 1]![1]);
  });

  it('scrollT 在區間頭尾是 0 → 1，區間外夾住', () => {
    const [a, b] = HERO_SCROLL.incident;
    expect(scrollT('incident', a)).toBe(0);
    expect(scrollT('incident', b)).toBe(1);
    expect(scrollT('incident', 0)).toBe(0);
    expect(scrollT('incident', 1)).toBe(1);
  });
});

describe('hero 標題影片（Pad／Mob 共用 pad 版）', () => {
  const files = {
    pc: { zh: '/img/hero/title_pc.mp4', en: '/img/hero/title_en_pc.mp4' },
    pad: { zh: '/img/hero/title_pad.mp4', en: '/img/hero/title_en_pad.mp4' },
    mob: { zh: '/img/hero/title_pad.mp4', en: '/img/hero/title_en_pad.mp4' },
  } as const;

  it.each(devices.flatMap((d) => (['zh', 'en'] as const).map((l) => [d, l] as const)))('%s／%s 用對的檔', (d, l) => {
    const el = heroScene(d, l).elements.find((e) => e.id === 'title')!;
    expect(el.sprite.src).toBe(files[d][l]);
    expect(existsSync(resolve(__dirname, '../public', `.${el.sprite.src}`))).toBe(true);
    // Mob 頂高（#127）：放進設計畫布、高度等於畫布高，左右超出被裁（見 hero-title-scale.spec.ts）；PC／Pad 整支放進舞台（不裁切，字不會超出視窗）
    expect(el.cover).toBe(d === 'mob' ? undefined : 'stage-contain');
    if (d === 'mob') expect(el.sprite.cellH).toBe(1920);
  });

  // 火熄滅（4-3 播完：原速播完或捲到 push 終點）標題才出現，依時間淡入
  // 1223（Pad 捲太快看不到標題）：淡入 400 → 200ms、完整的字至少停 0.5 秒才粉末化、粉末化限速（最快 HERO_TITLE_DISSOLVE_MIN_S 秒播完）
  it('等 4-3 播完才出現（時間淡入 200ms、完整停 0.5 秒），之後綁捲動播放（限速）到原本標題退場結束', () => {
    const el = scene.elements.find((e) => e.id === 'title')!;
    expect(el.afterSequence).toBe(true);
    expect(el.afterSequenceFade).toEqual({ delayMs: 0, durationMs: 200, holdMs: 500 });
    expect(el.playback).toEqual({ mode: 'scroll', range: HERO_TITLE_SCRUB, minDurationS: HERO_TITLE_DISSOLVE_MIN_S });
    expect(HERO_TITLE_DISSOLVE_MIN_S).toBeGreaterThanOrEqual(1.2);
    expect(HERO_TITLE_DISSOLVE_MIN_S).toBeLessThanOrEqual(1.5);
    // 關鍵幀不擋：T3 起就是 1，出現與否只看序列（4-3 在 T3 觸發，之前不可能播完）
    expect(el.keyframes.find((k) => k.opacity === 1)!.p).toBe(t3);
  });

  // 4-3 在 4.0 秒火幾乎熄滅後，4.167～4.417 秒底部又冒出一小團火（回光返照，設計師 1222 確認要看得到），
  // 4.5 秒剩一個小點、4.542 秒全黑：播到回光返照結束才當播完，片尾約 0.03 秒全黑不必等
  // 1222 改回綁捲動（1217 前的 push）：捲得比影片快就跟著捲動往前推，推到 push 終點時一定已播完回光返照
  it.each(devices)('%s：4-3 綁捲動往前推（push），推到終點時已播完回光返照（4.5 秒後），影片結束前就當播完', (d) => {
    const c43 = heroScene(d).elements.find((e) => e.id === '4-3')!;
    const pb = c43.playback;
    if (pb?.mode !== 'trigger') throw new Error('4-3 應由序列觸發播放');
    expect(pb.push).toEqual(HERO_C4_3_PUSH);
    expect(pb.push![0]).toBe(t3);
    // 1223：4-3 關鍵幀約 12 格一個，逐格 seek 會卡在舊的一格再跳（Pad 跳針）→ 改加速播，最快 4 倍
    // 捲過終點時剩下的 4 倍速 0.35 秒內播得完（中速捲動時剛好是回光返照那段）就播完，不直接跳到結尾
    // 1223 第 7 列（#125 回光返照一定要看得到）：捲過終點時還沒到回光返照，就跳到回光返照前（tail.fromS）以 2 倍播完
    expect(pb.pushRate).toEqual({ max: 4, catchUpS: 0.5, finishS: 0.35, tail: { fromS: C4_3_FLARE_FROM_S, rate: 2 } });
    const info = readMp4(readFileSync(resolve(__dirname, '../public', `.${c43.sprite.src}`)));
    const duration = info.duration / info.timescale;
    const tail = pb.pushRate!.tail!;
    // 結尾段起點在回光返照（4.167 秒起）之前、殘火那一格（不從大火直接跳到全黑），對齊格線（24fps）
    expect(tail.fromS).toBeLessThan(4.167);
    expect(tail.fromS).toBeGreaterThanOrEqual(3.9);
    expect(Math.round(tail.fromS * 24) / 24).toBeCloseTo(tail.fromS, 6);
    // seek 過去要從前一個關鍵幀解碼起：三載具關鍵幀位置不同（pc 3.54、pad 3.83、mob 3.875 秒），最多解 12 格
    const frame = Math.round(tail.fromS * 24); // 0 起算
    const prevKey = info.syncSamples ? Math.max(...info.syncSamples.filter((s) => s - 1 <= frame)) - 1 : frame;
    expect(frame - prevKey).toBeLessThanOrEqual(12);
    // 回光返照（4.167～4.417 秒）以 tail.rate 播，至少停 0.12 秒（看得出來）
    expect((4.417 - 4.167) / tail.rate).toBeGreaterThanOrEqual(0.12);
    // 最慢的交棒：max 倍 finishS 秒播到起點 + 結尾段 + seek 約 0.3 秒，仍在等結尾畫出來的保險時間內
    const tailS = (scrubTime(pb.push!, pb.push![1], duration) - tail.fromS) / tail.rate;
    expect(tailS).toBeLessThanOrEqual(0.3); // 標題最多晚約 0.3 秒出現
    expect((pb.pushRate!.finishS! + tailS + 0.3) * 1000).toBeLessThanOrEqual(PUSH_END_TIMEOUT_MS);
    expect(pb.endAt).toBeGreaterThan(4.5);
    expect(pb.endAt).toBeLessThan(duration);
    // push 終點對應的秒數（scrubTime 停在最後一格前）：回光返照結束之後
    expect(scrubTime(pb.push!, pb.push![1], duration)).toBeGreaterThan(4.5);
  });

  // 原本（1217 前）只推 40vh，回光返照只佔約 2vh、一捲就過；拉長到 120vh，回光返照約佔 6.6vh
  it('4-3 推進的捲動距離至少 100vh，推完後粉末化前至少留 100vh 給完整的標題', () => {
    expect(vh(HERO_C4_3_PUSH[1]) - vh(t3)).toBeGreaterThanOrEqual(100);
    expect(vh(HERO_TITLE_SCRUB[0]) - vh(HERO_C4_3_PUSH[1])).toBeGreaterThanOrEqual(100);
  });
});

describe('hero 標題在 4-3 播完後一定出現（不看捲動位置）', () => {
  const titleEl = scene.elements.find((e) => e.id === 'title')!;
  const c43Src = scene.elements.find((e) => e.id === '4-3')!.sprite.src;
  /** 剛過 T3 就停住不捲：遠在粉末化（與 1217 前的淡入位置 T3 + 40vh）之前 */
  const still = t3 + (HERO_TITLE_SCRUB[0] - t3) / 10;
  const tick = (s: PaperScene, progress: number, nowMs: number) => s.update({ progress, scrollPx: 0, dtMs: 16, nowMs });

  it('停在 T3 附近：4-3 播放中看不到，播完後 400ms 內淡入、停在第一格', () => {
    // 沒有影片元素（node 沒有 video）：4-3 標成載入中時序列停在 playing，拿掉就當播完
    const s = new PaperScene(scene, new Map());
    s.pending.add(c43Src);
    tick(s, still, 0);
    tick(s, still, 3000);
    expect(s.sequence).toMatchObject({ step: 1, phase: 'playing' });
    expect(s.stateOf('title')?.opacity).toBe(0);
    s.pending.delete(c43Src);
    tick(s, still, 4000); // 播完
    expect(s.sequenceDone()).toBe(true);
    expect(s.stateOf('4-3')?.opacity).toBe(0); // 最後一段、fade 0：直接切到背景
    tick(s, still, 4000 + TITLE_AFTER_C4.durationMs / 2);
    expect(s.stateOf('title')?.opacity).toBeCloseTo(0.5);
    tick(s, still, 4000 + TITLE_AFTER_C4.durationMs);
    expect(s.stateOf('title')?.opacity).toBe(1);
    // 還沒捲到粉末化：標題影片停在第一格（完整的字）
    expect(scrubTime(HERO_TITLE_SCRUB, still, 5)).toBe(0);
  });

  // 1222 改回綁捲動：一直往下捲的人，火跟著捲動熄滅，捲到 push 終點（火熄滅）標題才依時間淡入
  it('邊捲邊看：push 區間內 4-3 還在、標題看不到；捲到 push 終點序列當 4-3 播完，標題 400ms 內淡入', () => {
    const s = new PaperScene(scene, new Map());
    s.pending.add(c43Src); // 影片還沒播完（node 沒有 video，以載入中模擬）
    const [a, b] = HERO_C4_3_PUSH;
    tick(s, a + (b - a) * 0.5, 0);
    tick(s, a + (b - a) * 0.95, 200);
    expect(s.sequence).toMatchObject({ step: 1, phase: 'playing' });
    expect(s.stateOf('4-3')?.opacity).toBe(1);
    expect(s.stateOf('title')?.opacity).toBe(0);
    tick(s, b, 400);
    expect(s.sequenceDone()).toBe(true);
    expect(s.stateOf('4-3')?.opacity).toBe(0);
    tick(s, b, 400 + TITLE_AFTER_C4.durationMs / 2);
    expect(s.stateOf('title')?.opacity).toBeCloseTo(0.5);
    tick(s, b, 400 + TITLE_AFTER_C4.durationMs);
    expect(s.stateOf('title')?.opacity).toBe(1);
    // 還沒捲到粉末化：停在第一格（完整的字）
    expect(scrubTime(HERO_TITLE_SCRUB, b, 5)).toBe(0);
  });

  it('捲回 T3 前：序列重置，標題隱藏；再往下捲 4-3 重播，播完才又出現', () => {
    const s = new PaperScene(scene, new Map());
    tick(s, still, 0);
    tick(s, still, 16); // 沒有影片 → 播完
    tick(s, still, 1000);
    expect(s.stateOf('title')?.opacity).toBe(1);
    tick(s, t3 - 0.001, 1016);
    expect(s.sequence.step).toBe(0);
    expect(s.stateOf('title')?.opacity).toBe(0);
    s.pending.add(c43Src);
    tick(s, still, 1032);
    expect(s.sequence.phase).toBe('playing');
    expect(s.stateOf('title')?.opacity).toBe(0);
  });

  it('減少動態：越過 T3 序列直接當播完，標題立刻完整顯示', () => {
    const s = new PaperScene(scene, new Map());
    s.reduceMotion = true;
    s.pending.add(c43Src);
    tick(s, still, 0);
    expect(s.sequenceDone()).toBe(true);
    expect(s.stateOf('4-3')?.opacity).toBe(0);
    expect(s.stateOf('title')?.opacity).toBe(1);
  });

  it('T3 之前（序列還沒到 4-3）標題的關鍵幀就是 0', () => {
    expect(titleEl.keyframes.filter((k) => k.opacity !== undefined && k.p < t3).every((k) => k.opacity === 0)).toBe(true);
  });
});

// 1223（Pad 一撥 150～270vh、每秒 200～500vh，標題常被整段捲過）：標題時間保底。
// 粉末化仍綁捲動，但完整的字至少停 0.5 秒、粉末化最快 HERO_TITLE_DISSOLVE_MIN_S 秒播完；捲得慢時 1:1、往回直接倒回
describe('hero 標題時間保底（捲很快也看得到）', () => {
  const titleSrc = scene.elements.find((e) => e.id === 'title')!.sprite.src;
  const pOf = (v: number) => Math.min(1, v / (HERO_TRACK_VH - 100));
  const make = () => {
    const v = { paused: true, currentTime: 0, duration: 6.167, seeking: false, readyState: 4, pause() {} };
    const video = v as unknown as HTMLVideoElement;
    const s = new PaperScene(scene, new Map([[titleSrc, { source: video, pixelRatio: 1, video }]]));
    return { s, v };
  };
  const end = 6.167 - 1 / 30;
  /** 從 T3 前 10vh 以 speed（vh/s）一路往下捲，回傳各事件的時刻（ms） */
  const flyThrough = (speed: number) => {
    const { s, v } = make();
    let now = 0;
    let at = vh(t3) - 10;
    const ev: Record<string, number> = {};
    while (now < 8000) {
      s.update({ progress: pOf(at), scrollPx: 0, dtMs: 16, nowMs: now });
      if (ev.c43Done === undefined && s.sequenceDone()) ev.c43Done = now;
      if (ev.full === undefined && s.stateOf('title')!.opacity === 1) ev.full = now;
      if (ev.dissolve === undefined && v.currentTime > 0) ev.dissolve = now;
      if (ev.done === undefined && v.currentTime >= end - 1 / 120) ev.done = now; // syncVideo 差不到 1/120 秒就不 seek
      now += 16;
      at += (speed * 16) / 1000;
    }
    return ev;
  };

  it.each([200, 500, 1000])('一路以 %i vh/s 往下捲：淡入 ≤ 200ms、完整的字至少 0.5 秒、粉末化至少 HERO_TITLE_DISSOLVE_MIN_S 秒', (speed) => {
    const ev = flyThrough(speed);
    // 以 4-3 播完那一刻為準（每幀 16ms，「淡入完成」的那一幀可能晚幾 ms）
    expect(ev.full! - ev.c43Done!).toBeLessThanOrEqual(TITLE_AFTER_C4.durationMs + 16);
    expect(ev.dissolve! - ev.c43Done!).toBeGreaterThanOrEqual(TITLE_AFTER_C4.durationMs + 500);
    expect(ev.done! - ev.dissolve!).toBeGreaterThanOrEqual(HERO_TITLE_DISSOLVE_MIN_S * 1000 - 16);
  });

  it('慢慢捲（50vh/s）：粉末化完全跟著捲動（1:1），往回捲直接倒回', () => {
    const { s, v } = make();
    let now = 0;
    const tick = (at: number) => s.update({ progress: pOf(at), scrollPx: 0, dtMs: 16, nowMs: (now += 16) });
    for (let at = vh(t3) - 10; at < vh(HERO_TITLE_SCRUB[1]); at += 0.8) {
      tick(at);
      expect(v.currentTime, `${at}vh`).toBeCloseTo(scrubTime(HERO_TITLE_SCRUB, pOf(at), v.duration), 2);
    }
    const mid = (vh(HERO_TITLE_SCRUB[0]) + vh(HERO_TITLE_SCRUB[1])) / 2;
    tick(mid);
    expect(v.currentTime).toBeCloseTo(end / 2, 2);
  });

  it('粉末化結束後跑道還留約 100vh（TITLE_TAIL），捲得快時影片追完前舞台不會馬上被捲走', () => {
    expect(vh(1) - vh(HERO_TITLE_SCRUB[1])).toBeGreaterThanOrEqual(90);
  });
});

describe('hero 素材載入', () => {
  // 2-1（1217 起）、2-2、3-1～3-6 是 16:9 橫式、cover 舞台；mob 直式舞台改載裁切版（何時用、畫面是否一致見 hero-mob-crop.spec.ts）
  it.each([false, true])('mobCrop=%s：橫式幻燈片都 cover 舞台、檔案存在', (mobCrop) => {
    for (const id of ['2-1', '2-2', '3-1', '3-2', '3-3', '3-4', '3-5', '3-6']) {
      const el = heroScene('mob', 'zh', mobCrop).elements.find((e) => e.id === id)!;
      expect(el.cover).toBe('stage');
      expect(el.sprite.src).toBe(`/img/hero/${id}${mobCrop ? '_mob' : ''}.jpg`);
      expect(existsSync(resolve(__dirname, '../public', `.${el.sprite.src}`))).toBe(true);
    }
  });

  it.each(devices)('%s：沒給 mobCrop 時一律用整張', (d) => {
    expect(heroScene(d).elements.find((e) => e.id === '3-1')!.sprite.src).toBe('/img/hero/3-1.jpg');
  });

  // 1222 #124 靜態圖改 2 倍速後，2-2 到 V0 只剩約 374vh：改成 2-2 淡入完成就開始載（下載期間看的內容和 1217 版 700vh 相同）
  it('3-6v 影片（整頁最大的素材）延後到捲近才載：2-2 淡入完成後 1vh 內開始、出現前至少 350vh', () => {
    const el = scene.elements.find((e) => e.id === '3-6v')!;
    const shown = el.keyframes.find((k) => k.opacity === 1)!.p;
    expect(el.sprite.loadFrom).toBeDefined();
    expect(vh(shown) - vh(el.sprite.loadFrom!)).toBeGreaterThanOrEqual(350);
    const twoTwo = vh(scene.elements.find((e) => e.id === '2-2')!.keyframes.find((k) => k.opacity === 1)!.p);
    expect(vh(el.sprite.loadFrom!)).toBeGreaterThan(twoTwo);
    expect(vh(el.sprite.loadFrom!)).toBeLessThanOrEqual(twoTwo + 1);
  });

  // cover 元素交叉淡化時直接把下一格疊上去（scene.ts draw），來源必須不透明
  it.each(devices.flatMap((d) => [[d, false], [d, true]] as const))('%s（mobCrop=%s）：cover 元素的來源都不透明（jpg／mp4）', (d, mobCrop) => {
    for (const el of heroScene(d, 'zh', mobCrop).elements.filter((e) => e.cover))
      for (const src of el.sprite.srcs ?? [el.sprite.src]) expect(src, el.id).toMatch(/\.(jpg|mp4)$/);
  });
});

// 設計師回饋（1217、1222 #124）：C1～C3 靜態圖（1-1～3-6）連同事件文字、面罩字幕一起加快 HERO_FAST 倍（以設計稿反推的原始 vh 為 1 倍），
// 圖文對位不變；3-6v 之後（scrub、黑底、C4、標題）長度不變、只往前平移
describe('hero 靜態圖加速（HERO_FAST）', () => {
  const kfs = (id: string) => scene.elements.find((e) => e.id === id)!.keyframes;
  /** 淡入起點、完成點（vh） */
  const fadeOf = (id: string) => {
    const k = kfs(id).filter((x) => x.opacity !== undefined);
    const a = k.findIndex((x, i) => x.opacity === 0 && k[i + 1]?.opacity === 1);
    return [vh(k[a]!.p), vh(k[a + 1]!.p)] as const;
  };
  /** 被下一張蓋滿後隱藏的位置（vh）：最後一個 opacity 0 */
  const hideOf = (id: string) => vh(kfs(id).filter((x) => x.opacity === 0).at(-1)!.p);
  const stills = ['1-1', '1-2', '1-3', '2-1', '2-2', '3-1', '3-2', '3-3', '3-4', '3-5', '3-6'];
  const v36 = scene.elements.find((e) => e.id === '3-6v')!;
  const [v0, v1] = (v36.playback?.mode === 'scroll' ? v36.playback.range : [0, 0]).map(vh) as [number, number];
  const c41 = scene.elements.find((e) => e.id === '4-1')!.playback;
  const rollIn = vh(c41?.mode === 'trigger' ? c41.push![1] : 0);
  /** 設計稿原始（1 倍）的 C3 起點：3-1 開始淡入 */
  const C3_ORIGINAL = 629;

  it('倍率是 2（以原始速度為 1）', () => {
    expect(HERO_FAST).toBe(2);
  });

  it('C3 起點（3-1 開始淡入）＝ round(629 / HERO_FAST)', () => {
    expect(fadeOf('3-1')[0]).toBe(Math.round(C3_ORIGINAL / HERO_FAST));
  });

  it('1-1～3-6 交叉淡化：每張都等下一張淡入完成才隱藏（沒有黑底空檔）', () => {
    for (let i = 0; i < stills.length - 1; i++) {
      const next = stills[i + 1]!;
      expect(hideOf(stills[i]!), `${stills[i]} → ${next}`).toBeGreaterThanOrEqual(fadeOf(next)[1]);
    }
  });

  it('2-2 停留接 3-1：停留長度是原始 102vh 的 1/HERO_FAST（不留洞、不重疊）', () => {
    // C3 起點取整數，最多差 0.5vh
    expect(Math.abs(fadeOf('3-1')[0] - fadeOf('2-2')[1] - 102 / HERO_FAST)).toBeLessThanOrEqual(0.5);
  });

  it('3-6 停留接 3-6v：停留到 V0 是原始 68vh 的 1/HERO_FAST；之後墊在 3-6v 下面，V1 一起硬切', () => {
    expect(hideOf('3-6')).toBe(v1);
    expect(v0 - fadeOf('3-6')[1]).toBeCloseTo(68 / HERO_FAST, 3);
  });

  it.each(['2-1', '2-2', '3-1', '3-2', '3-3', '3-4', '3-5', '3-6'])('%s 淡入長度是原始 68vh 的 1/HERO_FAST', (id) => {
    const [a, b] = fadeOf(id);
    expect(b - a).toBeCloseTo(68 / HERO_FAST, 3);
  });

  it('事件文字、面罩字幕的捲動長度是原始 329／296vh 的 1/HERO_FAST，與圖片對位不變', () => {
    const [ia, ib] = HERO_SCROLL.incident.map(vh) as [number, number];
    const [ma, mb] = HERO_SCROLL.mask.map(vh) as [number, number];
    expect(ib - ia).toBeCloseTo(329 / HERO_FAST, 3);
    expect(mb - ma).toBeCloseTo(296 / HERO_FAST, 3);
    // 原始：事件文字 126（1-3 淡入前 10vh）起；面罩字幕在 3-1 淡入後 13vh 起
    expect(ia).toBeCloseTo(126 / HERO_FAST, 3);
    expect(ma - fadeOf('3-1')[0]).toBeCloseTo(13 / HERO_FAST, 3);
  });

  it('3-6v 之後長度不變：scrub 150、黑底 140、4-1 push 80、區 0 400、4-3 push 120、標題停格 222、粉末化 214、結尾 100（1223 時間保底由 14 加長）', () => {
    expect(v1 - v0).toBe(150);
    expect(vh(t1) - v1).toBe(140);
    expect(rollIn - vh(t1)).toBe(80);
    expect(vh(t3) - vh(t1)).toBe(400);
    expect(vh(HERO_C4_3_PUSH[1]) - vh(t3)).toBe(120);
    expect(vh(HERO_TITLE_SCRUB[0]) - vh(t3)).toBe(222);
    expect(vh(HERO_TITLE_SCRUB[1]) - vh(HERO_TITLE_SCRUB[0])).toBe(214);
    expect(vh(1) - vh(HERO_TITLE_SCRUB[1])).toBe(100);
  });

  it('跑道 ＝ C3 起點 ＋ C3（原始 646vh）/HERO_FAST ＋ 3-6v 之後 1676 ＋ 一個畫面 100', () => {
    expect(HERO_TRACK_VH).toBe(Math.round(C3_ORIGINAL / HERO_FAST) + 646 / HERO_FAST + 150 + 140 + 400 + 222 + 214 + 100 + 100);
  });
});

// 影片載入保護（architecture/2026-12-23-hero-video-loading-design.md）
describe('hero 影片沒到時的保護', () => {
  it('開場 Loading 只等首屏的 1-1～1-3（影片、後面的插畫都在背景載）', () => {
    const sprites = scene.elements.map((e) => e.sprite);
    expect([...loadingGate(sprites)]).toEqual(['1-1', '1-2', '1-3'].map((n) => `/img/hero/${n}.jpg`));
  });

  it.each(['pc', 'pad', 'mob'] as const)('%s：C4 火球影片都有 poster，圖檔（含 webp）存在，位置在格子附近', (d) => {
    for (const el of heroScene(d).elements.filter((e) => /^4-\d$/.test(e.id))) {
      const poster = el.sprite.poster;
      expect(poster?.src, el.id).toBe(C4_POSTER);
      expect(poster!.rect).toEqual(C4_POSTER_RECT[d]);
      const [x, y, w, h] = poster!.rect;
      // 火球在畫面中間：poster 的中心落在格子中央附近
      expect(Math.abs(x + w / 2 - 0.5)).toBeLessThan(0.05);
      expect(Math.abs(y + h / 2 - 0.35)).toBeLessThan(0.1);
    }
    expect(existsSync(resolve(__dirname, '../public', `.${C4_POSTER}`))).toBe(true);
    expect(existsSync(resolve(__dirname, '../public', `.${webpOf(C4_POSTER)}`))).toBe(true);
  });

  it('poster 寬高比和 fire-loop.jpg（604×812）一致：對齊時沒有拉伸', () => {
    const cells = { pc: [1920, 1080], pad: [1024, 1366], mob: [1080, 1920] } as const;
    for (const d of ['pc', 'pad', 'mob'] as const) {
      const [, , w, h] = C4_POSTER_RECT[d];
      const [cw, ch] = cells[d];
      expect((w * cw) / (h * ch), d).toBeCloseTo(604 / 812, 2);
    }
  });

  it('標題、3-6v 沒有 poster：標題沒到時 Hero.vue 顯示文字標題，3-6v 下面墊 3-6 靜態圖', () => {
    for (const d of ['pc', 'pad', 'mob'] as const) {
      const els = heroScene(d).elements;
      expect(els.find((e) => e.id === 'title')!.sprite.poster).toBeUndefined();
      expect(els.find((e) => e.id === '3-6v')!.sprite.poster).toBeUndefined();
    }
  });
});
