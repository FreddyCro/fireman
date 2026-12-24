// 02 重大火災 vs 殉職 pc 動畫：點數要和設計稿的數字一致
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  barX,
  buildFireDots,
  CHART,
  chartPan,
  DEATHS,
  dotRectBox,
  FIRE_COLS,
  fireFieldGeometry,
  fireGrid,
  FIRES,
  firesShown,
  LAYOUTS,
  PERIODS,
  stateAt,
  visibleDotRects,
  YEARS,
} from '../app/utils/02.no-trapped/fireChart';
import type { DotRect } from '../app/utils/02.no-trapped/fireChart';

describe('fireChart', () => {
  const dots = buildFireDots();
  const n = dots.x.length;

  it('火災點：設計稿 1 有 33381 顆，減到設計稿 2 剩 14234 顆', () => {
    expect(n).toBe(PERIODS[0].fires);
    expect(dots.removed).toBe(PERIODS[0].fires - PERIODS[1].fires);
    expect(dots.survivors).toBe(PERIODS[1].fires);
  });

  /** 前 count 顆點各列的 x（由下往上） */
  const rowsOf = (count: number) => {
    const rows = new Map<number, number[]>();
    for (let i = 0; i < count; i++) {
      const key = Math.round(dots.y[i]! * 1000);
      rows.set(key, [...(rows.get(key) ?? []), dots.x[i]!]);
    }
    return [...rows.entries()].sort((a, b) => b[0] - a[0]).map(([, xs]) => xs);
  };

  // #131 設計回饋：每一排都要填滿（一排固定 200 顆），餘數只在最上面那排、靠左
  it.each([
    ['設計稿 1', PERIODS[0].fires],
    ['設計稿 2', PERIODS[1].fires],
    ['剛好整除', FIRE_COLS * 3],
    ['不滿一排', 7],
  ])('%s（%i 顆）：除了最上面那排，每排都是 200 顆；最上面那排靠左', (_, count) => {
    const rows = rowsOf(count);
    expect(rows).toHaveLength(Math.ceil(count / FIRE_COLS));
    rows.slice(0, -1).forEach((xs) => expect(xs).toHaveLength(FIRE_COLS));
    const top = rows.at(-1)!;
    expect(top).toHaveLength(count % FIRE_COLS || FIRE_COLS);
    expect(Math.min(...top)).toBe(Math.min(...rows[0]!));
  });

  // #131：火災點增減方向同殉職點（由左到右一排排）：減少時從最上面那排的最右邊開始消失
  it('剩 k 顆時，下一顆消失的點在最上面那排的最右邊', () => {
    for (const k of [n, n - 1, n - 181, n - 182, PERIODS[1].fires, 201, 200, 2]) {
      const last = k - 1;
      let minY = Infinity;
      for (let i = 0; i < k; i++) minY = Math.min(minY, dots.y[i]!);
      expect(dots.y[last], `k=${k}`).toBe(minY);
      for (let i = 0; i < k; i++) if (dots.y[i] === minY) expect(dots.x[i]!, `k=${k}`).toBeLessThanOrEqual(dots.x[last]!);
    }
  });

  it('看得到的點數：1 → 2 減到 14234，→ 3 減到只剩留到最後的那顆（左下角）', () => {
    expect(firesShown(dots, 0, 0)).toBe(n);
    expect(firesShown(dots, dots.removed, 0)).toBe(dots.survivors);
    expect(firesShown(dots, dots.removed, dots.survivors - 1)).toBe(1);
    expect(firesShown(dots, dots.removed, dots.survivors + 5)).toBe(1);
    expect(dots.keep).toBe(0);
    let maxY = -Infinity;
    let minX = Infinity;
    for (let i = 0; i < n; i++) {
      maxY = Math.max(maxY, dots.y[i]!);
      minX = Math.min(minX, dots.x[i]!);
    }
    expect(dots.y[0]).toBe(maxY);
    expect(dots.x[0]).toBe(minX);
  });

  it('白點放大在其他點全部消失之後才開始', () => {
    for (let p = 0; p <= 1; p += 0.001) {
      const s = stateAt(p);
      if (s.collapse < 1) expect(s.enlarge, `p=${p}`).toBe(0);
    }
  });

  it('逐年資料：年份 23 根長條、折線 22 點；兩段火災加總等於 PERIODS（1224 核稿：2004–2014 為 33381、減少 19147）', () => {
    expect(DEATHS).toHaveLength(YEARS.length);
    expect(FIRES).toHaveLength(YEARS.length - 1);
    expect(FIRES.slice(0, 11).reduce((a, b) => a + b)).toBe(PERIODS[0].fires);
    expect(FIRES.slice(11).reduce((a, b) => a + b)).toBe(PERIODS[1].fires);
    expect(PERIODS[0].fires - PERIODS[1].fires).toBe(19147);
    expect(DEATHS.slice(0, 11).reduce((a, b) => a + b)).toBe(PERIODS[0].deaths);
  });

  it('時間軸頭尾：起點是設計稿 1，終點圖表全長出來', () => {
    expect(stateAt(0)).toMatchObject({ shrink: 0, collapse: 0, align: 0, grow: 0, compareOpacity: 1 });
    expect(stateAt(1)).toMatchObject({ shrink: 1, collapse: 1, align: 1, grow: YEARS.length, chartOpacity: 1 });
  });

  // 設計師回饋：圖表原地淡入再接綁捲動的動態；結尾置中原地淡出，再接下一段文字
  it('舞台頭尾原地淡入、淡出：起點與終點透明，淡入完才開始動', () => {
    expect(stateAt(0).stageOpacity).toBe(0);
    expect(stateAt(1).stageOpacity).toBe(0);
    let firstOpaque = 0;
    while (stateAt(firstOpaque).stageOpacity < 1) firstOpaque += 0.001;
    expect(stateAt(firstOpaque).shrink).toBe(0);
    expect(stateAt(0.5).stageOpacity).toBe(1);
  });
});

// pad、mob 沒有稿，照 03 的規則延伸（2026-12-08）
describe('fireChart LAYOUTS', () => {
  const dots = buildFireDots();
  /** 某一幕點陣（火災＋殉職）在 layout 的左右範圍 */
  const extent = (id: keyof typeof LAYOUTS, scene: 0 | 1) => {
    const L = LAYOUTS[id];
    const c = L.compare[scene];
    let maxX = 0;
    const count = scene === 0 ? dots.x.length : dots.survivors;
    for (let i = 0; i < count; i++) maxX = Math.max(maxX, dots.x[i]!);
    return { left: c.fireX, fireRight: c.fireX + maxX * L.dots.scale, deathRight: c.deathX + (25 + 140) * L.dots.scale };
  };

  it.each(['pc', 'pad', 'mob'] as const)('%s：兩幕的點陣都在 frame 內、火災組與殉職組不重疊', (id) => {
    const L = LAYOUTS[id];
    for (const scene of [0, 1] as const) {
      const e = extent(id, scene);
      expect(e.left).toBeGreaterThanOrEqual(0);
      expect(e.deathRight).toBeLessThanOrEqual(L.frame.w);
      expect(e.fireRight).toBeLessThan(L.compare[scene].deathX + 25 * L.dots.scale);
    }
  });

  it('mob 點陣在內文欄（26–388）內', () => {
    const e = extent('mob', 0);
    expect(e.left).toBeGreaterThanOrEqual(25);
    expect(e.deathRight).toBeLessThanOrEqual(389);
  });

  it('pc、pad 圖表放得下，不平移', () => {
    expect(chartPan(LAYOUTS.pc, YEARS.length)).toBe(0);
    expect(chartPan(LAYOUTS.pad, YEARS.length)).toBe(0);
  });

  it('mob 長條長滿時圖表右緣貼齊內文欄右緣，之前不超過', () => {
    const L = LAYOUTS.mob;
    const end = chartPan(L, YEARS.length);
    // 圖表右緣（含右軸）貼齊內文欄右緣
    expect(L.chart.x + CHART.w - end).toBeCloseTo(L.frame.w - L.chart.x);
    expect(chartPan(L, 1)).toBe(0);
    for (let g = 1; g <= YEARS.length; g += 0.5) {
      const front = L.chart.x + barX(0) + CHART.barW + (Math.min(g, YEARS.length) - 1) * CHART.barPitch - chartPan(L, g);
      expect(front).toBeLessThanOrEqual(L.frame.w - L.chart.x + 0.001);
    }
  });
});

// pad、mob 捲動卡頓：點陣改成「整片畫進離屏 canvas，每格 clip 幾個矩形貼上」。
// 這裡驗證矩形範圍跟逐顆判斷的規則完全一樣（一顆一火災，不合併點）：看得到的是第 1～shown−1 顆（第 0 顆 dots.keep 另外畫）。
describe('fireChart 點陣快取：看得到的點用矩形表示', () => {
  const dots = buildFireDots();
  const n = dots.x.length;
  /** 逐顆的規則：true = 不畫 */
  const hidden = (i: number, shown: number) => i >= shown;
  /** 矩形蓋到的點（第 i 點在第 floor(i/200) 列、第 i%200 欄）；先標一次再逐顆比，比逐顆問每個矩形快很多 */
  const colOf = (i: number) => i % FIRE_COLS;
  const cover = new Uint8Array(n);
  const markRects = (rects: DotRect[]) => {
    cover.fill(0);
    for (const r of rects)
      for (let row = r.r0; row < r.r1; row++)
        for (let c = r.c0; c < r.c1; c++) {
          const i = row * FIRE_COLS + c;
          if (i < n) cover[i] = 1;
        }
  };

  /** 要驗的 shown：整段時間軸實際會出現的值、全範圍等距取樣、列的交界前後 */
  const samples = (() => {
    const set = new Set<number>();
    for (let p = 0; p <= 1; p += 0.0005) {
      const s = stateAt(p);
      set.add(firesShown(dots, Math.round(dots.removed * s.shrink), Math.round((dots.survivors - 1) * s.collapse)));
    }
    for (let v = 1; v <= n; v += 37) set.add(v);
    for (const base of [0, FIRE_COLS, FIRE_COLS * 2, FIRE_COLS * 71, FIRE_COLS * 166])
      for (const d of [-1, 0, 1, 2]) if (base + d >= 1 && base + d <= n) set.add(base + d);
    for (const v of [1, 2, 3, dots.survivors - 1, dots.survivors, dots.survivors + 1, n - 1, n]) set.add(v);
    return [...set];
  })();

  it('每個 shown 下，矩形剛好框住看得到的點、不含任何消失的點與另外畫的 dots.keep', () => {
    let maxRects = 0;
    const bad: string[] = [];
    for (const shown of samples) {
      const rects = visibleDotRects(dots, shown);
      maxRects = Math.max(maxRects, rects.length);
      markRects(rects);
      if (cover[dots.keep]) bad.push(`shown=${shown} keep`);
      for (let i = 0; i < n; i++) {
        if (i === dots.keep) continue;
        if (hidden(i, shown) === (cover[i] === 1)) {
          bad.push(`shown=${shown} i=${i}`);
          break;
        }
      }
    }
    expect(bad).toEqual([]);
    expect(samples.length).toBeGreaterThan(1000);
    // 第 0 列扣掉 dots.keep 的後半、中間整列、最上面那列的前半：最多 3 個矩形，遠少於逐顆的 3.5 萬個
    expect(maxRects).toBeLessThanOrEqual(3);
  });

  // 裝置像素：舞台縮放 × dpr（dpr 上限 2；mob 375 寬約 0.906）
  const pixelScales = [2, 1, 1.5, 2 * 0.906, 0.906, 0.75, 0.5];
  const pixelSamples = samples.filter((_, j) => j % Math.ceil(samples.length / 14) === 0).concat([n, dots.survivors, 1]);

  it.each(['pc', 'pad', 'mob'] as const)('%s：貼上的像素跟逐顆畫的像素一樣（離屏 canvas 座標）', (id) => {
    const L = LAYOUTS[id];
    for (const K of pixelScales) {
      const g = fireFieldGeometry(L, dots, 1 / K);
      const { w, h, n: size } = g;
      const all = new Uint8Array(w * h);
      const fill = (buf: Uint8Array, x: number, y: number, bw: number, bh: number) => {
        for (let yy = y; yy < y + bh; yy++) buf.fill(1, yy * w + x, yy * w + x + bw);
      };
      for (let i = 0; i < n; i++) if (i !== dots.keep) fill(all, g.dx[i]!, g.dy[i]!, size, size);
      // 點與點不重疊時（實際的縮放），逐顆檢查：看得到的點整顆在矩形內、消失的點完全碰不到矩形
      let overlap = false;
      for (let i = 1; i < n && !overlap; i++) {
        if (colOf(i) > 0 && g.dx[i]! - g.dx[i - 1]! < size) overlap = true;
        if (i >= FIRE_COLS && g.dy[i - FIRE_COLS]! - g.dy[i]! < size) overlap = true;
      }
      const bad: string[] = [];
      for (const shown of pixelSamples) {
        const rects = visibleDotRects(dots, shown);
        const boxes = rects.map((r) => dotRectBox(g, dots, r));
        const vis = new Uint8Array(w * h);
        const cover = new Uint8Array(w * h);
        for (const b of boxes) fill(cover, b.x, b.y, b.w, b.h);
        for (let i = 0; i < n; i++) {
          if (i === dots.keep) continue;
          if (!hidden(i, shown)) fill(vis, g.dx[i]!, g.dy[i]!, size, size);
          else if (!overlap) {
            const [x, y] = [g.dx[i]!, g.dy[i]!];
            if (boxes.some((b) => x < b.x + b.w && x + size > b.x && y < b.y + b.h && y + size > b.y))
              bad.push(`K=${K} shown=${shown} hidden i=${i}`);
          }
        }
        let diff = 0;
        for (let p = 0; p < w * h; p++) if ((all[p]! & cover[p]!) !== vis[p]!) diff++;
        if (diff) bad.push(`K=${K} shown=${shown} 差 ${diff} px`);
      }
      expect(bad, id).toEqual([]);
      if (K >= 1) expect(overlap, `${id} K=${K}`).toBe(false);
    }
  });
});

// #131（1223 設計回饋）：「元素沒有上下左右都等距、有摩爾紋」。點距換成裝置像素不是整數，逐顆四捨五入後
// 間距 2、3px 混在一起（dpr 1.5 時每 8 排就有一排黏在一起）。改成整數點距、左右上下同一個值。
describe('fireChart 點陣等距（裝置像素）', () => {
  const dots = buildFireDots();
  const rows = Math.ceil(dots.x.length / FIRE_COLS);
  // 舞台縮放 × dpr：pc、pad 縮放 1（dpr 1、1.25、1.5、2），mob 375／360 寬縮放約 0.906／0.87（dpr 2）
  const pixelScales = { pc: [1, 1.25, 1.5, 2], pad: [1, 1.5, 2], mob: [2 * 0.906, 2 * 0.87, 2] };

  it.each(['pc', 'pad', 'mob'] as const)('%s：每一欄、每一排的間距都一樣，左右等於上下，點不黏在一起', (id) => {
    const L = LAYOUTS[id];
    for (const K of pixelScales[id]) {
      const g = fireFieldGeometry(L, dots, 1 / K);
      const xs = new Set<number>();
      const ys = new Set<number>();
      for (let c = 1; c < FIRE_COLS; c++) xs.add(g.dx[c]! - g.dx[c - 1]!);
      for (let r = 1; r < rows; r++) ys.add(g.dy[(r - 1) * FIRE_COLS]! - g.dy[r * FIRE_COLS]!);
      expect([...xs], `${id} K=${K} 左右`).toHaveLength(1);
      expect([...ys], `${id} K=${K} 上下`).toEqual([...xs]);
      expect([...xs][0]!, `${id} K=${K}`).toBeGreaterThan(g.n);
    }
  });

  it.each(['pc', 'pad', 'mob'] as const)('%s：點陣以標籤為中心、底邊貼齊點陣區底，不壓到年份、不碰到殉職點', (id) => {
    const L = LAYOUTS[id];
    const c = L.compare[0];
    const bottom = L.dots.top + 384 * L.dots.scale;
    for (const K of [...pixelScales[id], 0.8, 1.75]) {
      const g = fireFieldGeometry(L, dots, 1 / K);
      const center = c.fireX + (g.x0 + g.w / 2) / K;
      expect(Math.abs(center - c.fireLabelX), `${id} K=${K} 置中`).toBeLessThanOrEqual(1 / K);
      expect(Math.abs((g.y0 + g.h) / K - bottom), `${id} K=${K} 底`).toBeLessThanOrEqual(1 / K);
      expect(g.y0 / K, `${id} K=${K} 年份`).toBeGreaterThan(L.periodTop + 35);
      expect(c.fireX + (g.x0 + g.w) / K, `${id} K=${K} 殉職點`).toBeLessThan(c.deathX + 25 * L.dots.scale);
    }
  });
});

// 點距不到 2 個裝置像素（例如桌機把視窗拉窄到 mob、dpr 1～1.5）時，放不下「點＋1px 間距」：
// 整片填滿，但用點的覆蓋率當透明度，看起來是均勻的灰，不會變成一塊亮白或一條條的摩爾紋。
describe('fireChart 點陣：點距不到 2px 時整片均勻填滿', () => {
  it('mob、dpr 1.5：點距 1、整片半透明；dpr 2 以上：點距 ≥ 2、不透明', () => {
    const L = LAYOUTS.mob;
    const low = fireGrid(L, 1 / (1.5 * 0.906));
    expect(low.pitch).toBe(1);
    expect(low.alpha).toBeGreaterThan(0.2);
    expect(low.alpha).toBeLessThan(0.5);
    const high = fireGrid(L, 1 / (2 * 0.906));
    expect(high.pitch).toBeGreaterThanOrEqual(2);
    expect(high.alpha).toBe(1);
  });
});

// 設計師回饋（12/24）：mob 標題折在「減少」後面、下方數字放大到同 03 工廠／倉庫圖
describe('mob 標題折行與數字字級', () => {
  const read = (p: string) => readFileSync(resolve(__dirname, '../app', p), 'utf8').replaceAll('\r\n', '\n');
  const no = read('components/02.no-trapped/NoTrappedFireChart.scss');
  const vi = read('components/03.violation/ViolationFireChart.scss');
  /** 選擇器（可能是並列的其中一個）的所有規則內容 */
  const rules = (scss: string, selector: string) =>
    [...scss.matchAll(/^ {2}(&[^{]*?) \{\n([\s\S]*?)^ {2}\}/gm)]
      .filter((m) => m[1]!.split(/,\s*/).includes(selector))
      .map((m) => m[2]!)
      .join('');
  const prop = (css: string, name: string) => [...css.matchAll(new RegExp(`^\\s*${name}: ([^;]+);`, 'gm'))].map((m) => m[1]);

  it('數字字級、行高同 03（中文 32/44、英文 32/40），mob 沒有另外縮小', () => {
    const [viZh = '', viEn = ''] = rules(vi, '&__value').split('&:lang(en)');
    expect(prop(rules(no, '&__value'), 'font-size')).toEqual(['32px']);
    expect(prop(viZh, 'font-size')).toEqual(['32px']);
    expect(prop(rules(no, '&__value'), 'line-height')).toEqual(prop(viZh, 'line-height'));
    expect(prop(rules(no, '&--mob &__value:lang(en)'), 'line-height')).toEqual(prop(viEn, 'line-height'));
    expect(prop(viEn, 'line-height')).toEqual(['40px']);
    expect(rules(no, '&--mob &__value')).toBe('');
    // 字重、字距兩邊都沒另外設（沿用內文）
    for (const css of [rules(no, '&__value'), rules(vi, '&__value')]) expect(css).not.toMatch(/font-weight|letter-spacing/);
  });

  it('標題只在空格折行，每段都放得進 mob 標題框（30px 字）', () => {
    expect(rules(no, '&--mob &__title')).toContain('word-break: keep-all');
    const title: string = JSON.parse(read('locales/zh/section-no-trapped.json')).fireChart.title;
    expect(title.split(' ')).toEqual(['近10年重大火災減少', '殉職人數卻增加']);
    for (const part of title.split(' ')) expect(part.length * 30).toBeLessThanOrEqual(LAYOUTS.mob.title.w);
  });
});
