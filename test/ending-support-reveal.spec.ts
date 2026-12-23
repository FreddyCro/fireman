import { describe, expect, it } from 'vitest';
import { FIRE_LOOP, SUPPORT_REVEAL, supportRevealDelays } from '../app/utils/05.ending/collage';

// 設計師回饋 1223 第 59 列：火球 → 標題 → 內文 → 訂閱按鈕依序出現，
// 「目前時間拖太長，不用等全部出現完才出現下一個」：順序不變，下一項在上一項做到一半前就開始。
describe('ending support reveal', () => {
  const d = supportRevealDelays();
  const { fadeMs } = SUPPORT_REVEAL;

  it('順序：標題 → 內文 → 訂閱按鈕', () => {
    expect(d.title).toBeGreaterThan(0);
    expect(d.body).toBeGreaterThan(d.title);
    expect(d.cta).toBeGreaterThan(d.body);
  });

  it('下一項在上一項淡入做到一半前就開始（重疊）', () => {
    expect(d.body - d.title).toBeLessThanOrEqual(fadeMs * 0.5);
    expect(d.cta - d.body).toBeLessThanOrEqual(fadeMs * 0.5);
  });

  it('標題不等火球成形（約 1 秒）就開始，但要在火星冒出（0.25 秒）之後', () => {
    expect(d.title).toBeGreaterThan(250);
    expect(d.title).toBeLessThan(FIRE_LOOP.loopFrom * 1000 * 0.5);
  });

  it('點火到訂閱按鈕完整出現比改前（2.4 秒）短三成以上', () => {
    expect(d.total).toBe(d.cta + fadeMs);
    expect(d.total).toBeLessThanOrEqual(2400 * 0.7);
  });
});
