import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SUPPORT_REVEAL, supportRevealDelays } from '../app/utils/05.ending/collage';
import { createRevealGate } from '../app/utils/05.ending/reveal-gate';

// 設計師「先火球出現，再依序出現標題、內文、訂閱按鈕」：文字的時間差從火球影片真的開始播算起；
// 影片一直沒開始（網路慢、被擋）也不能讓文字卡住不出現，點火後逾時就照樣出現。
describe('ending support reveal gate', () => {
  const TIMEOUT = 750;
  let onReveal: ReturnType<typeof vi.fn>;
  let gate: ReturnType<typeof createRevealGate>;

  beforeEach(() => {
    vi.useFakeTimers();
    onReveal = vi.fn();
    gate = createRevealGate({ timeoutMs: TIMEOUT, onReveal });
  });
  afterEach(() => {
    gate.reset();
    vi.useRealTimers();
  });

  it('影片開始播才放行文字', () => {
    const token = gate.arm();
    vi.advanceTimersByTime(300);
    expect(onReveal).not.toHaveBeenCalled();
    gate.started(token);
    expect(onReveal).toHaveBeenCalledTimes(1);
  });

  it('影片一直沒開始：點火後逾時照樣放行，之後影片才開始也不重複', () => {
    const token = gate.arm();
    vi.advanceTimersByTime(TIMEOUT - 1);
    expect(onReveal).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onReveal).toHaveBeenCalledTimes(1);
    gate.started(token);
    expect(onReveal).toHaveBeenCalledTimes(1);
  });

  it('已經放行後逾時不會再觸發', () => {
    const token = gate.arm();
    gate.started(token);
    vi.advanceTimersByTime(TIMEOUT * 2);
    expect(onReveal).toHaveBeenCalledTimes(1);
  });

  it('往回捲（reset）後，舊的開播通知和逾時都不算', () => {
    const token = gate.arm();
    gate.reset();
    gate.started(token);
    vi.advanceTimersByTime(TIMEOUT * 2);
    expect(onReveal).not.toHaveBeenCalled();
  });

  it('重新點火：只認這一次的開播通知', () => {
    const old = gate.arm();
    gate.reset();
    const now = gate.arm();
    gate.started(old);
    expect(onReveal).not.toHaveBeenCalled();
    gate.started(now);
    expect(onReveal).toHaveBeenCalledTimes(1);
  });

  it('沒有點火時的開播通知（例如回到視窗續播）不放行', () => {
    gate.started(0);
    expect(onReveal).not.toHaveBeenCalled();
  });
});

describe('ending support reveal fallback timing', () => {
  it('影片沒開始時，標題最晚在點火後 maxTitleMs 出現', () => {
    const d = supportRevealDelays();
    expect(d.fallbackStartMs + d.title).toBe(SUPPORT_REVEAL.maxTitleMs);
    expect(d.fallbackStartMs).toBeGreaterThan(0);
    expect(SUPPORT_REVEAL.maxTitleMs).toBeLessThanOrEqual(1200);
  });
});
