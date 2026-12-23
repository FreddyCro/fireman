// 尾聲拼貼照片淡入的觸發線（設計師回饋 1223 第 58 列「PAD 後面的圖出現的時間點可以再提早一點」）
import { describe, expect, it } from 'vitest';
import {
  HERO,
  HERO_DOCK,
  heroDockStartLine,
  LAYOUTS,
  PAD_REVEAL_LEAD,
  padRevealLead,
  revealLine,
  type Breakpoint,
} from '../app/utils/05.ending/collage';
import { SCROLL_TIMING } from '../app/utils/scroll-timing';

const { focusLine } = SCROLL_TIMING;

describe('revealLine', () => {
  it('pc、mob 一律是 focusLine（不受縮小進度、視窗比例影響）', () => {
    for (const [vw, vh] of [
      [1280, 720],
      [1440, 900],
      [1920, 1080],
      [414, 896],
      [375, 667],
    ] as const) {
      for (const p of [0, 0.5, 1]) {
        expect(revealLine('pc', vw, vh, p)).toBe(focusLine);
        expect(revealLine('mob', vw, vh, p)).toBe(focusLine);
      }
    }
  });

  it.each([
    [768, 1024, 0.289],
    [834, 1194, 0.304],
    [1024, 1366, 0.289],
    [1024, 768, 0.125],
    [1180, 820, 0.095],
  ])('pad %ix%i 縮完的提早量約 %f 個畫面高', (vw, vh, lead) => {
    expect(padRevealLead(vw, vh)).toBeCloseTo(lead, 3);
    expect(revealLine('pad', vw, vh, 1)).toBeCloseTo(focusLine + lead, 3);
  });

  it('線到視窗底的距離以拼貼寬換算＝ PC 16:9（(1 − focusLine) × vw / refAspect）', () => {
    for (const [vw, vh] of [
      [768, 1024],
      [834, 1194],
      [1024, 1366],
    ] as const) {
      const gap = (1 - revealLine('pad', vw, vh, 1)) * vh;
      expect(gap).toBeCloseTo(((1 - focusLine) * vw) / PAD_REVEAL_LEAD.refAspect, 6);
    }
  });

  it('大圖還沒開始縮時跟原本一樣，縮小期間線性增加；進度超出 0～1 會夾住', () => {
    expect(revealLine('pad', 768, 1024, 0)).toBe(focusLine);
    expect(revealLine('pad', 768, 1024, -0.5)).toBe(focusLine);
    expect(revealLine('pad', 768, 1024, 0.5)).toBeCloseTo(focusLine + padRevealLead(768, 1024) / 2, 6);
    expect(revealLine('pad', 768, 1024, 2)).toBe(revealLine('pad', 768, 1024, 1));
  });

  it('提早量不為負（比 16:9 還寬時不改）、不超過上限', () => {
    expect(padRevealLead(1279, 600)).toBe(0);
    expect(padRevealLead(768, 100000)).toBeLessThanOrEqual(PAD_REVEAL_LEAD.max);
  });
});

// 模擬捲動：sb＝空位下緣在視窗的 y（px），往下捲時變小。拼貼框隨視窗寬縮放、上緣疊進空位 overlap
function simulate(bp: Breakpoint, vw: number, vh: number, line: (p: number) => number) {
  const { frame, stack } = LAYOUTS[bp];
  const k = vw / frame.w;
  const spacerH = (vw * HERO.h) / HERO.w;
  const sbStart = heroDockStartLine(bp, vh, spacerH) + spacerH;
  const sbEnd = vh * HERO_DOCK.endLine;
  const progress = (sb: number) => Math.min(1, Math.max(0, (sbStart - sb) / (sbStart - sbEnd)));
  const photos = stack.filter((r) => r.id !== HERO.id);
  const at: Record<string, { sb: number; p: number }> = {};
  for (let sb = vh * 2; sb > -vh * 2; sb -= 0.5) {
    const collageTop = sb - frame.overlap * k;
    for (const r of photos) {
      if (at[r.id]) continue;
      if (collageTop + (r.y - frame.y) * k < line(progress(sb)) * vh) at[r.id] = { sb, p: progress(sb) };
    }
  }
  return { at, photos, sbEnd };
}

describe('pad 照片提早出現（模擬捲動）', () => {
  const sizes = [
    [768, 1024],
    [834, 1194],
    [1024, 1366],
  ] as const;
  // PC 16:9 第一張照片出現時，大圖縮到幾成
  const pc = simulate('pc', 1280, 720, () => focusLine);
  const pcFirst = Math.min(...Object.values(pc.at).map((v) => v.p));

  it.each(sizes)('%ix%i：每張都不比原本晚，大圖縮完後出現的提早 lead 個畫面高', (vw, vh) => {
    const before = simulate('pad', vw, vh, () => focusLine);
    const after = simulate('pad', vw, vh, (p) => revealLine('pad', vw, vh, p));
    const lead = padRevealLead(vw, vh) * vh;
    for (const r of after.photos) {
      const a = after.at[r.id]!;
      const b = before.at[r.id]!;
      expect(a.sb).toBeGreaterThanOrEqual(b.sb);
      // 原本就在縮完之後、提早後也還在縮完之後的（最後一張 gear）：整整提早 lead
      if (a.sb <= after.sbEnd) expect(a.sb - b.sb).toBeCloseTo(lead, 0);
    }
  });

  it.each(sizes)('%ix%i：出現順序不變（照框內 y 由上而下）', (vw, vh) => {
    const after = simulate('pad', vw, vh, (p) => revealLine('pad', vw, vh, p));
    const byY = [...after.photos].sort((a, b) => a.y - b.y).map((r) => r.id);
    const bySb = [...after.photos].sort((a, b) => after.at[b.id]!.sb - after.at[a.id]!.sb).map((r) => r.id);
    expect(bySb).toEqual(byY);
  });

  it.each(sizes)('%ix%i：第一張不會在大圖縮得比 PC 還少時就疊上來', (vw, vh) => {
    const after = simulate('pad', vw, vh, (p) => revealLine('pad', vw, vh, p));
    const first = Math.min(...Object.values(after.at).map((v) => v.p));
    expect(pcFirst).toBeGreaterThan(0.1);
    expect(first).toBeGreaterThanOrEqual(pcFirst);
  });
});
