import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadingGate, VIDEO_READY_TIMEOUT_MS, waitVideoReady } from '../app/utils/paper-scroll/assets';
import type { SpriteConfig } from '../app/utils/paper-scroll/types';

// node 沒有 HTMLVideoElement：只做 readyState 與事件
function fakeVideo(readyState = 0) {
  const listeners = new Map<string, Set<(e: Event) => void>>();
  const v = {
    readyState,
    addEventListener: (type: string, fn: (e: Event) => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener: (type: string, fn: (e: Event) => void) => listeners.get(type)?.delete(fn),
    emit(type: string, readyState?: number) {
      if (readyState !== undefined) v.readyState = readyState;
      for (const fn of [...(listeners.get(type) ?? [])]) fn({ type } as Event);
    },
    count: () => [...listeners.values()].reduce((n, s) => n + s.size, 0),
  };
  return v;
}

describe('waitVideoReady（影片等第一格，有上限）', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('已經有第一格：立刻 ready', async () => {
    await expect(waitVideoReady(fakeVideo(2) as unknown as HTMLVideoElement)).resolves.toBe('ready');
  });

  it('loadeddata 或 canplay（readyState ≥ 2）都算 ready，並拿掉監聽', async () => {
    for (const type of ['loadeddata', 'canplay']) {
      const v = fakeVideo();
      const p = waitVideoReady(v as unknown as HTMLVideoElement);
      v.emit(type, 2);
      await expect(p).resolves.toBe('ready');
      expect(v.count()).toBe(0);
    }
  });

  it('只有 metadata（readyState 1）不算：iOS 這時第一格還沒解碼，畫出來是黑的', async () => {
    const v = fakeVideo();
    const p = waitVideoReady(v as unknown as HTMLVideoElement, 1000);
    v.emit('canplay', 1); // 事件來了但 readyState 不到 2
    vi.advanceTimersByTime(1000);
    await expect(p).resolves.toBe('timeout');
  });

  it(`一直沒有資料（iOS 擋自動播放）：${VIDEO_READY_TIMEOUT_MS}ms 後 timeout，不會永遠卡住`, async () => {
    const v = fakeVideo();
    const p = waitVideoReady(v as unknown as HTMLVideoElement);
    vi.advanceTimersByTime(VIDEO_READY_TIMEOUT_MS - 1);
    let settled = false;
    void p.then(() => (settled = true));
    await Promise.resolve();
    expect(settled).toBe(false);
    vi.advanceTimersByTime(1);
    await expect(p).resolves.toBe('timeout');
    expect(v.count()).toBe(0);
  });

  it('錯誤也 resolve（error），不 reject：場景照樣拿到影片、改畫 poster', async () => {
    const v = fakeVideo();
    const p = waitVideoReady(v as unknown as HTMLVideoElement);
    v.emit('error');
    await expect(p).resolves.toBe('error');
  });

  it('上限 3～4 秒', () => {
    expect(VIDEO_READY_TIMEOUT_MS).toBeGreaterThanOrEqual(3000);
    expect(VIDEO_READY_TIMEOUT_MS).toBeLessThanOrEqual(4000);
  });
});

describe('loadingGate（開場 Loading 要等的素材）', () => {
  const img = (src: string, o: Partial<SpriteConfig> = {}): SpriteConfig => ({ src, frames: 1, cellW: 1, cellH: 1, ...o });
  const vid = (src: string, o: Partial<SpriteConfig> = {}): SpriteConfig => img(src, { kind: 'video', ...o });

  it('只等 priority 與 gate 的圖', () => {
    const g = loadingGate([img('a', { priority: true }), img('b', { gate: true }), img('c'), vid('v', { gate: true })]);
    expect([...g]).toEqual(['a', 'b']);
  });

  it('都沒標：等不延後載入的圖；影片一律不等', () => {
    const g = loadingGate([img('a'), img('b', { loadFrom: 0.5 }), vid('v')]);
    expect([...g]).toEqual(['a']);
  });
});
