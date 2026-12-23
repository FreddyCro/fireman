import { describe, expect, it } from 'vitest';
import {
  applySequenceEvent,
  chaseRate,
  chaseScrub,
  PLAY_RETRY_MS,
  presentedFrames,
  primeVideo,
  RVFC_STALE_MS,
  scrubFraction,
  setPlayIntent,
  suspendVideo,
  syncVideo,
  trackPresentedFrames,
  tryPlay,
  videoDrawable,
  videoEnded,
  wantsPlay,
} from '../app/utils/paper-scroll/video';

// node 沒有 HTMLVideoElement，用最小假物件；只碰 loop／paused／currentTime／duration／ended／seeking／playbackRate／play／pause
function fakeVideo(
  over: Partial<{ ended: boolean; paused: boolean; loop: boolean; currentTime: number; duration: number; seeking: boolean; playbackRate: number }> = {},
) {
  const calls: string[] = [];
  const v = {
    ended: false,
    paused: true,
    loop: true,
    currentTime: 0,
    duration: 3,
    seeking: false,
    playbackRate: 1,
    play() {
      calls.push('play');
      v.paused = false;
      return Promise.resolve();
    },
    pause() {
      calls.push('pause');
      v.paused = true;
    },
    ...over,
  };
  return { v: v as unknown as HTMLVideoElement, raw: v, calls };
}

describe('applySequenceEvent', () => {
  // 評審發現：loadVideo 對所有影片設 loop = true，有 loop 的影片 ended 永遠是 false、播到底會跳回 0，
  // 序列的「播完」偵測就會失效。trigger 影片一拿到序列指令就要把 loop 關掉。
  it('play：關掉 loop、回到第 0 格、開始播放', () => {
    const { v, raw, calls } = fakeVideo({ paused: false, currentTime: 1.2 });
    applySequenceEvent(v, 'play');
    expect(raw.loop).toBe(false);
    expect(raw.currentTime).toBe(0);
    expect(calls).toEqual(['pause', 'play']);
  });

  it('reset：關掉 loop、回到第 0 格、保持暫停', () => {
    const { v, raw, calls } = fakeVideo({ paused: false, currentTime: 2 });
    applySequenceEvent(v, 'reset');
    expect(raw.loop).toBe(false);
    expect(raw.currentTime).toBe(0);
    expect(raw.paused).toBe(true);
    expect(calls).toEqual(['pause']);
  });

  it('play／reset 都把加速播的倍率還原成 1×', () => {
    for (const type of ['play', 'reset'] as const) {
      const { v, raw } = fakeVideo({ paused: false, currentTime: 2, playbackRate: 3 });
      applySequenceEvent(v, type);
      expect(raw.playbackRate).toBe(1);
    }
  });
});

describe('chaseRate（加速播：依落後秒數決定倍率）', () => {
  it('沒落後或超前：原速 1×', () => {
    expect(chaseRate(0, 4)).toBe(1);
    expect(chaseRate(-1, 4)).toBe(1);
    expect(chaseRate(Number.NaN, 4)).toBe(1);
  });

  it('落後越多越快（約 catchUpS 秒追上），夾在 max；以 0.25 為一階，免得每幀都改 playbackRate', () => {
    expect(chaseRate(0.25, 4, 0.5)).toBe(1.5);
    expect(chaseRate(0.5, 4, 0.5)).toBe(2);
    expect(chaseRate(1.5, 4, 0.5)).toBe(4);
    expect(chaseRate(10, 4, 0.5)).toBe(4);
    expect(chaseRate(0.33, 4, 0.5) * 4).toBe(Math.round(chaseRate(0.33, 4, 0.5) * 4));
  });
});

describe('chaseScrub（限速 scrub）', () => {
  it('沒設 minDurationS：直接等於目標（原本的綁捲動）', () => {
    expect(chaseScrub(0, 1, 16)).toBe(1);
  });

  it('往前最快每秒 1/minDurationS：捲得再快也要 minDurationS 秒才播完整段', () => {
    let s = 0;
    let ms = 0;
    while (s < 1) {
      s = chaseScrub(s, 1, 16, 1.5);
      ms += 16;
    }
    expect(ms).toBeGreaterThanOrEqual(1500);
    expect(ms).toBeLessThan(1500 + 16 * 2);
  });

  it('捲得慢（目標每幀前進的比限速少）：完全跟著捲動 1:1', () => {
    expect(chaseScrub(0.2, 0.205, 16, 1.5)).toBe(0.205);
  });

  it('往回捲：直接倒回目標，不限速', () => {
    expect(chaseScrub(0.8, 0.1, 16, 1.5)).toBe(0.1);
  });
});

describe('scrubFraction', () => {
  it('進度在區間內的比例，區間外夾住', () => {
    expect(scrubFraction([0.2, 0.6], 0.4)).toBeCloseTo(0.5);
    expect(scrubFraction([0.2, 0.6], 0)).toBe(0);
    expect(scrubFraction([0.2, 0.6], 1)).toBe(1);
  });
});

describe('syncVideo scroll + 外部給的 scrub 比例', () => {
  it('有 scrub 時照它 seek，不看 p（限速 scrub 由場景算）', () => {
    const { v, raw } = fakeVideo({ currentTime: 0, duration: 6 });
    syncVideo(v, { mode: 'scroll', range: [0.2, 0.6] }, 0.6, true, false, 0.5);
    expect(raw.currentTime).toBeCloseTo(0.5 * (6 - 1 / 30));
  });
});

describe('syncVideo trigger + push + pushRate（加速播，不逐格 seek）', () => {
  const pb = { mode: 'trigger', push: [0.5, 0.7], pushRate: { max: 4, catchUpS: 0.5 } } as const;

  it('播放中落後捲動位置：調快 playbackRate，不 seek', () => {
    const { v, raw } = fakeVideo({ paused: false, currentTime: 0.2 });
    syncVideo(v, pb, 0.6, true, false); // 目標約 1.48 秒，落後約 1.28 秒
    expect(raw.currentTime).toBe(0.2);
    expect(raw.playbackRate).toBe(3.5);
  });

  it('追上或超前捲動位置（停住不捲）：回到原速 1×', () => {
    const { v, raw } = fakeVideo({ paused: false, currentTime: 2, playbackRate: 3 });
    syncVideo(v, pb, 0.6, true, false);
    expect(raw.playbackRate).toBe(1);
    expect(raw.currentTime).toBe(2);
  });

  it('捲過 push 終點：原速、seek 到結尾（最後一格前）一次，seek 中不重複', () => {
    const { v, raw } = fakeVideo({ paused: false, currentTime: 1, playbackRate: 4 });
    syncVideo(v, pb, 0.75, true, false);
    expect(raw.playbackRate).toBe(1);
    expect(raw.currentTime).toBeCloseTo(3 - 1 / 30);
    raw.seeking = true;
    raw.currentTime = 2.5; // 假裝 seek 中（不會再下一次 seek）
    syncVideo(v, pb, 0.75, true, false);
    expect(raw.currentTime).toBe(2.5);
  });

  it('finishS：捲過終點時剩下的以最快倍率 finishS 秒內播得完，就不 seek、最快倍率播完（中途的畫面，例：回光返照，照樣播出來）', () => {
    const fin = { ...pb, pushRate: { max: 4, catchUpS: 0.5, finishS: 0.35 } } as const;
    const near = fakeVideo({ paused: false, currentTime: 2, playbackRate: 2 }); // 剩 0.97 秒 ≤ 4 × 0.35
    syncVideo(near.v, fin, 0.75, true, false);
    expect(near.raw.currentTime).toBe(2);
    expect(near.raw.playbackRate).toBe(4);
    const far = fakeVideo({ paused: false, currentTime: 0.5, playbackRate: 2 }); // 剩 2.47 秒：來不及，直接 seek
    syncVideo(far.v, fin, 0.75, true, false);
    expect(far.raw.currentTime).toBeCloseTo(3 - 1 / 30);
    expect(far.raw.playbackRate).toBe(1);
  });

  describe('tail：結尾段一定播出來（例：4-3 回光返照）', () => {
    // 片長 3 秒，結尾 ≈ 2.967；結尾段從 2 秒起、最快 2 倍
    const tl = { ...pb, pushRate: { max: 4, catchUpS: 0.5, finishS: 0.1, tail: { fromS: 2, rate: 2 } } } as const;

    it('捲過終點、還沒到結尾段：seek 到結尾段起點（不是結尾），以 tail.rate 播完；seek 中不重複', () => {
      const { v, raw } = fakeVideo({ paused: false, currentTime: 0.5, playbackRate: 4 });
      syncVideo(v, tl, 0.75, true, false);
      expect(raw.currentTime).toBe(2);
      expect(raw.playbackRate).toBe(2);
      raw.seeking = true;
      raw.currentTime = 1.99; // 假裝 seek 中
      syncVideo(v, tl, 0.75, true, false);
      expect(raw.currentTime).toBe(1.99);
    });

    it('捲過終點、離結尾段起點 max × finishS 秒內：不 seek，最快倍率播到起點', () => {
      const { v, raw } = fakeVideo({ paused: false, currentTime: 1.7, playbackRate: 1 }); // 差 0.3 ≤ 4 × 0.1
      syncVideo(v, tl, 0.75, true, false);
      expect(raw.currentTime).toBe(1.7);
      expect(raw.playbackRate).toBe(4);
    });

    it('捲過終點、已在結尾段：不 seek，以 tail.rate 播到結尾（不是 max）', () => {
      const { v, raw } = fakeVideo({ paused: false, currentTime: 2.3, playbackRate: 4 });
      syncVideo(v, tl, 0.75, true, false);
      expect(raw.currentTime).toBe(2.3);
      expect(raw.playbackRate).toBe(2);
    });

    it('推進中、已在結尾段：追趕倍率不超過 tail.rate；沒落後照樣原速', () => {
      const lag = fakeVideo({ paused: false, currentTime: 2.1 });
      syncVideo(lag.v, tl, 0.699, true, false); // 目標約 2.96，落後約 0.86 → chaseRate 封頂 4
      expect(lag.raw.playbackRate).toBe(2);
      expect(lag.raw.currentTime).toBe(2.1);
      const idle = fakeVideo({ paused: false, currentTime: 2.1, playbackRate: 2 });
      syncVideo(idle.v, tl, 0.6, true, false);
      expect(idle.raw.playbackRate).toBe(1);
    });

    it('播到結尾就回原速', () => {
      const { v, raw } = fakeVideo({ paused: false, currentTime: 2.99, playbackRate: 2 });
      syncVideo(v, tl, 0.75, true, false);
      expect(raw.playbackRate).toBe(1);
      expect(raw.currentTime).toBe(2.99);
    });
  });

  it('已播到結尾之後不再往回 seek', () => {
    const { v, raw } = fakeVideo({ paused: false, currentTime: 2.99 });
    syncVideo(v, pb, 0.75, true, false);
    expect(raw.currentTime).toBe(2.99);
  });

  it('沒在播（已播完停住、被 reset）就不碰', () => {
    const { v, raw } = fakeVideo({ paused: true, currentTime: 0, playbackRate: 1 });
    syncVideo(v, pb, 0.6, true, false);
    expect(raw.playbackRate).toBe(1);
    expect(raw.currentTime).toBe(0);
  });
});

describe('syncVideo trigger + push', () => {
  const push = { mode: 'trigger', push: [0.5, 0.7] } as const;

  it('播放中捲得比影片快：往前快轉到捲動位置對應的秒數', () => {
    const { v, raw } = fakeVideo({ paused: false, currentTime: 0.2 });
    syncVideo(v, push, 0.6, true, false);
    expect(raw.currentTime).toBeCloseTo(0.5 * (3 - 1 / 30));
  });

  it('只往前不往後：影片已播到比捲動位置後面就不動', () => {
    const { v, raw } = fakeVideo({ paused: false, currentTime: 2 });
    syncVideo(v, push, 0.6, true, false);
    expect(raw.currentTime).toBe(2);
  });

  it('捲到區間終點就快轉到結尾（videoEnded 成立）', () => {
    const { v, raw } = fakeVideo({ paused: false, currentTime: 0.2 });
    syncVideo(v, push, 0.7, true, false);
    expect(videoEnded(v, 0)).toBe(true);
    expect(raw.currentTime).toBeLessThan(3);
  });

  it('沒在播（已播完停住、被 reset）或沒設 push 就不碰', () => {
    const paused = fakeVideo({ paused: true, currentTime: 0 });
    syncVideo(paused.v, push, 0.7, true, false);
    expect(paused.raw.currentTime).toBe(0);
    const plain = fakeVideo({ paused: false, currentTime: 0.2 });
    syncVideo(plain.v, { mode: 'trigger' }, 0.7, true, false);
    expect(plain.raw.currentTime).toBe(0.2);
  });
});

describe('videoEnded', () => {
  it('ended 旗標或接近結尾都算播完', () => {
    expect(videoEnded(fakeVideo({ ended: true }).v, 0)).toBe(true);
    expect(videoEnded(fakeVideo({ currentTime: 2.97 }).v, 0)).toBe(true);
  });

  it('剛 reset 到第 0 格不算播完', () => {
    expect(videoEnded(fakeVideo({ currentTime: 0 }).v, 100)).toBe(false);
  });

  it('play() 被拒絕或解碼卡住：進區超過「片長 + 1 秒」就當播完，序列不會卡住', () => {
    const stuck = fakeVideo({ currentTime: 0, paused: true, duration: 3 }).v;
    expect(videoEnded(stuck, 3900)).toBe(false);
    expect(videoEnded(stuck, 4100)).toBe(true);
  });

  it('endAt：播到 endAt 就算播完，不必等到片尾', () => {
    expect(videoEnded(fakeVideo({ paused: false, currentTime: 3.9, duration: 4.58 }).v, 3900, 4)).toBe(false);
    expect(videoEnded(fakeVideo({ paused: false, currentTime: 4, duration: 4.58 }).v, 4000, 4)).toBe(true);
    // 沒給 endAt 時同一個位置還沒播完
    expect(videoEnded(fakeVideo({ paused: false, currentTime: 4, duration: 4.58 }).v, 4000)).toBe(false);
  });

  it('endAt：剛 reset 到第 0 格不算播完；時間保險改成「endAt + 1 秒」', () => {
    const stuck = fakeVideo({ currentTime: 0, duration: 4.58 }).v;
    expect(videoEnded(stuck, 4900, 4)).toBe(false);
    expect(videoEnded(stuck, 5100, 4)).toBe(true);
    // duration 還不知道時同樣以 endAt 為準（比保險片長 5 秒短）
    const unknown = fakeVideo({ duration: Number.NaN }).v;
    expect(videoEnded(unknown, 5100, 4)).toBe(true);
  });

  it('endAt 比片長還長時照片長算', () => {
    const v = fakeVideo({ currentTime: 0, duration: 3 }).v;
    expect(videoEnded(v, 4100, 10)).toBe(true);
    expect(videoEnded(fakeVideo({ currentTime: 2.97, duration: 3 }).v, 0, 10)).toBe(true);
  });

  it('duration 還不知道時只靠時間保險（當作 5 秒）', () => {
    const v = fakeVideo({ duration: Number.NaN }).v;
    expect(videoEnded(v, 1000)).toBe(false);
    expect(videoEnded(v, 6100)).toBe(true);
  });
});

describe('播放意圖（wantsPlay）', () => {
  it('序列 play／reset、loop 看得到與否會設定意圖；scroll 影片永遠不要播', () => {
    const { v } = fakeVideo();
    applySequenceEvent(v, 'play');
    expect(wantsPlay(v)).toBe(true);
    applySequenceEvent(v, 'reset');
    expect(wantsPlay(v)).toBe(false);
    syncVideo(v, { mode: 'loop' }, 0, true, false);
    expect(wantsPlay(v)).toBe(true);
    syncVideo(v, { mode: 'loop' }, 0, false, false);
    expect(wantsPlay(v)).toBe(false);
    setPlayIntent(v, true);
    syncVideo(v, { mode: 'scroll', range: [0, 1] }, 0.5, true, false);
    expect(wantsPlay(v)).toBe(false);
  });
});

describe('tryPlay（play() 被拒後不要每幀重試）', () => {
  it(`被拒後 ${PLAY_RETRY_MS}ms 內不再叫 play，之後再試`, async () => {
    let calls = 0;
    const v = { play: () => (calls++, Promise.reject(new Error('NotAllowedError'))) } as unknown as HTMLVideoElement;
    tryPlay(v);
    await Promise.resolve();
    await Promise.resolve();
    const t = performance.now();
    tryPlay(v, t + 10);
    tryPlay(v, t + PLAY_RETRY_MS - 50);
    expect(calls).toBe(1);
    tryPlay(v, t + PLAY_RETRY_MS + 50);
    expect(calls).toBe(2);
  });
});

describe('primeVideo（先播一下讓 iOS 解碼第一格）', () => {
  it('播起來後場景不要它播就停；場景要它播（序列已經 play）就不停', async () => {
    const a = fakeVideo();
    primeVideo(a.v);
    await Promise.resolve();
    await Promise.resolve();
    expect(a.raw.paused).toBe(true);
    const b = fakeVideo();
    primeVideo(b.v);
    setPlayIntent(b.v, true); // play 還沒 resolve 前序列就要它播
    await Promise.resolve();
    await Promise.resolve();
    expect(b.raw.paused).toBe(false);
  });

  it('play() 被拒不丟錯', async () => {
    const v = { play: () => Promise.reject(new Error('NotAllowedError')) } as unknown as HTMLVideoElement;
    expect(() => primeVideo(v)).not.toThrow();
    await Promise.resolve();
  });
});

describe('videoDrawable', () => {
  it('readyState ≥ 2（HAVE_CURRENT_DATA）才能畫；只有 metadata 不算', () => {
    expect(videoDrawable({ readyState: 1 } as HTMLVideoElement)).toBe(false);
    expect(videoDrawable({ readyState: 2 } as HTMLVideoElement)).toBe(true);
  });

  it('已經有過畫面的影片 seek 中（readyState 暫時掉到 1）仍算能畫：元素留著上一格（1223 Pad 標題 scrub 時跳出文字標題）', () => {
    const v = { readyState: 4, seeking: false } as { readyState: number; seeking: boolean };
    expect(videoDrawable(v as HTMLVideoElement)).toBe(true);
    v.readyState = 1;
    v.seeking = true;
    expect(videoDrawable(v as HTMLVideoElement)).toBe(true);
  });

  it('從來沒有畫面的影片 seek 中不算能畫', () => {
    expect(videoDrawable({ readyState: 1, seeking: true } as HTMLVideoElement)).toBe(false);
  });

  it('suspendVideo 釋放後重新載入，seek 中不算能畫（舊畫面已丟掉）', () => {
    const v = {
      readyState: 4,
      seeking: false,
      pause() {},
      removeAttribute() {},
      load() {},
    } as unknown as HTMLVideoElement & { readyState: number; seeking: boolean };
    expect(videoDrawable(v)).toBe(true);
    suspendVideo(v);
    Object.assign(v, { readyState: 1, seeking: true });
    expect(videoDrawable(v)).toBe(false);
  });
});

describe('presentedFrames（rVFC 影格數）', () => {
  const make = (paused: boolean) => {
    let cb: ((now: number, meta: { presentedFrames: number }) => void) | undefined;
    const v = { paused, requestVideoFrameCallback: (f: typeof cb) => ((cb = f), 1) } as unknown as HTMLVideoElement;
    trackPresentedFrames(v);
    return { v, fire: (n: number) => cb!(0, { presentedFrames: n }) };
  };

  it('沒有 rVFC 或還沒回呼：undefined（呼叫端改用 currentTime）', () => {
    expect(presentedFrames({ paused: false } as HTMLVideoElement)).toBeUndefined();
    expect(presentedFrames(make(false).v)).toBeUndefined();
  });

  it(`播放中超過 ${RVFC_STALE_MS}ms 沒回呼：當作瀏覽器沒在呈現，undefined；暫停時不過期`, () => {
    const playing = make(false);
    playing.fire(5);
    const t = performance.now();
    expect(presentedFrames(playing.v, t)).toBe(5);
    expect(presentedFrames(playing.v, t + RVFC_STALE_MS + 50)).toBeUndefined();
    const paused = make(true);
    paused.fire(7);
    expect(presentedFrames(paused.v, t + 10_000)).toBe(7);
  });
});
