// 04 四縣市地圖（ManpowerMaps.vue）效能改寫的護欄：
// 預先投影＋簡化的靜態圖資（scripts/manpower-maps.mjs → app/assets/data/manpower-maps.json）、
// 每個縣市一張 SVG 且 key 穩定（utils/04.manpower/mapCarousel.ts）、事件委派。
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import shapesJson from '../app/assets/data/manpower-maps.json';
import topo from '../app/assets/data/tw-towns-full.json';
import stations from '../app/assets/data/manpower-stations.json';
import counts from '../app/assets/data/manpower-fire-counts.json';
import { mod, pinsPath, planMove, regionOffsets, toDesign } from '../app/utils/04.manpower/mapCarousel';
import type { MapShapes } from '../app/utils/04.manpower/mapCarousel';

const shapes = shapesJson as unknown as MapShapes;
const FIRE_COUNTS = counts as Record<string, number>;
// 同 app/utils/04.manpower/maps.ts 的 REGIONS、REGION_START（那邊用 ~ alias import JSON，vitest 載不到）
const REGIONS = [{ county: '10013' }, { county: '65000' }, { county: '68000' }, { county: '66000' }];
const REGION_START = 1;
const towns = (topo as unknown as { objects: { towns: { geometries: { properties: Record<string, string> }[] } } }).objects.towns
  .geometries;

/** 把相對座標 path 解回絕對座標的環（只會出現 M／m／l／z） */
function parseRings(d: string): [number, number][][] {
  const tokens = d.match(/[MmLlZz]|-?\d*\.?\d+/g) ?? [];
  const rings: [number, number][][] = [];
  let cmd = '';
  let cur: [number, number] = [0, 0];
  let start: [number, number] = [0, 0];
  for (let i = 0; i < tokens.length; ) {
    const t = tokens[i]!;
    if (/[A-Za-z]/.test(t)) {
      cmd = t;
      i++;
      if (cmd === 'z' || cmd === 'Z') cur = start;
      continue;
    }
    const x = Number(tokens[i]);
    const y = Number(tokens[i + 1]);
    i += 2;
    if (cmd === 'M' || cmd === 'm') {
      cur = cmd === 'M' ? [x, y] : [cur[0] + x, cur[1] + y];
      start = cur;
      rings.push([cur]);
      cmd = 'l'; // m 後面接的座標是 l
    } else {
      cur = [cur[0] + x, cur[1] + y];
      rings.at(-1)!.push(cur);
    }
  }
  return rings;
}

describe('預先投影＋簡化的圖資', () => {
  it('與腳本輸出一致（改了腳本、圖資或 REGIONS 要重跑 node scripts/manpower-maps.mjs）', () => {
    expect(() => execFileSync('node', ['scripts/manpower-maps.mjs', '--check'], { stdio: 'pipe' })).not.toThrow();
  });

  it('縣市清單：maps.ts 的 REGIONS、腳本的 COUNTIES、本測試三處一致', () => {
    const codes = (src: string) => [...src.matchAll(/'(\d{5})'/g)].map((m) => m[1]);
    const maps = readFileSync('app/utils/04.manpower/maps.ts', 'utf8').match(/REGIONS[\s\S]*?\];/)![0];
    const script = readFileSync('scripts/manpower-maps.mjs', 'utf8').match(/const COUNTIES = \[.*\]/)![0];
    expect(codes(maps)).toEqual(REGIONS.map((r) => r.county));
    expect(codes(script)).toEqual(REGIONS.map((r) => r.county));
    expect(readFileSync('app/utils/04.manpower/maps.ts', 'utf8')).toContain(`REGION_START = ${REGION_START}`);
  });

  it('四個縣市都有，鄉鎮與 TopoJSON 一一對應，名稱、通報數都在（彈出視窗要用）', () => {
    expect(Object.keys(shapes.regions).sort()).toEqual(REGIONS.map((r) => r.county).sort());
    for (const r of REGIONS) {
      const src = towns.filter((g) => g.properties.COUNTYCODE === r.county);
      const out = shapes.regions[r.county]!.towns;
      expect(out.map((t) => t.code).sort()).toEqual(src.map((g) => g.properties.TOWNCODE).sort());
      for (const t of out) {
        const p = src.find((g) => g.properties.TOWNCODE === t.code)!.properties;
        expect(t.name).toBe(p.TOWNNAME);
        expect(t.nameEn).toBe(p.TOWNENG);
        expect(FIRE_COUNTS[t.code], t.code).toBeTypeOf('number');
      }
    }
  });

  it('每條 path 都是封閉的環、至少三個點，而且都在 viewBox 內', () => {
    for (const r of Object.values(shapes.regions)) {
      const [, , w, h] = r.viewBox;
      for (const t of r.towns) {
        expect(t.d).toMatch(/^M[^A-Za-z]/);
        expect(t.d.endsWith('z')).toBe(true);
        const rings = parseRings(t.d);
        expect(rings.length).toBeGreaterThan(0);
        for (const ring of rings) {
          expect(ring.length).toBeGreaterThanOrEqual(3);
          for (const [x, y] of ring) {
            expect(x).toBeGreaterThanOrEqual(0);
            expect(y).toBeGreaterThanOrEqual(0);
            expect(x).toBeLessThanOrEqual(w);
            expect(y).toBeLessThanOrEqual(h);
          }
        }
      }
    }
  });

  it('座標在 0.5 px 格點上（相鄰鄉鎮共用邊界的點完全相同，不會有縫）', () => {
    for (const r of Object.values(shapes.regions)) {
      for (const t of r.towns) {
        for (const ring of parseRings(t.d)) for (const [x, y] of ring) expect([(x * 2) % 1, (y * 2) % 1]).toEqual([0, 0]);
      }
    }
  });

  it('viewBox 撐滿 pc 地圖框 620×500 的其中一邊（1 單位 ＝ pc 的 1 CSS px）', () => {
    for (const r of Object.values(shapes.regions)) {
      const [, , w, h] = r.viewBox;
      expect(Math.max(w / 620, h / 500)).toBeCloseTo(1, 2);
    }
  });

  it('資料量：path 總字元數不到 6 萬（原本四縣市 41 萬、畫面上 7 張 69 萬）', () => {
    const chars = Object.values(shapes.regions).reduce((s, r) => s + r.towns.reduce((a, t) => a + t.d.length, 0), 0);
    expect(chars).toBeLessThan(60000);
  });

  it('據點換算到同一套設計座標，都落在該縣市的 viewBox 內', () => {
    for (const r of REGIONS) {
      const shape = shapes.regions[r.county]!;
      const list = (stations as { county: string; lon: number; lat: number }[]).filter((s) => s.county === r.county);
      expect(list.length).toBeGreaterThan(0);
      for (const s of list) {
        const [x, y] = toDesign(shape, s.lon, s.lat);
        expect(x).toBeGreaterThan(0);
        expect(y).toBeGreaterThan(0);
        expect(x).toBeLessThan(shape.viewBox[2]);
        expect(y).toBeLessThan(shape.viewBox[3]);
      }
      expect(pinsPath(shape, list).match(/h0/g)).toHaveLength(list.length);
    }
  });
});

describe('輪播位置（每個縣市一張、key 穩定）', () => {
  const N = REGIONS.length;

  it('任何位置：四張剛好佔 −1、0、1 與一側的 ±2，目前縣市在 0', () => {
    for (let pos = -6; pos <= 6; pos++) {
      for (const dir of [1, -1] as const) {
        const o = regionOffsets(pos, N, dir);
        expect(o[mod(pos, N)]).toBe(0);
        expect([...o].sort((a, b) => a - b)).toEqual(dir > 0 ? [-2, -1, 0, 1] : [-1, 0, 1, 2]);
      }
    }
  });

  it('連續往同一方向走：除了從另一側繞回來的那張，每張每次只移一格；繞回來的先 jump 到畫面外的進場位置', () => {
    for (const step of [1, -1]) {
      let pos = REGION_START;
      let prev = regionOffsets(pos, N, -1);
      for (let k = 0; k < 12; k++) {
        pos += step;
        const plan = planMove(prev, pos, step);
        expect(plan.final).toEqual(regionOffsets(pos, N, step > 0 ? 1 : -1));
        plan.final.forEach((o, i) => {
          if (plan.jumps.includes(i)) {
            // jump：瞬間移到畫面外（±2）的進場那一側，下一幀只再滑一格
            expect(Math.abs(plan.staged[i]!)).toBe(2);
            expect(plan.staged[i]! - o).toBe(step);
          } else {
            expect(Math.abs(o - prev[i]!)).toBeLessThanOrEqual(1);
            expect(plan.staged[i]).toBe(o);
          }
        });
        // 同一時間最多一張需要 jump
        expect(plan.jumps.length).toBeLessThanOrEqual(1);
        prev = plan.final;
      }
    }
  });

  it('往回走（折返）不需要 jump：剛滑出去的那張就停在那一側', () => {
    const p1 = planMove(regionOffsets(1, N, -1), 2, 1);
    const p2 = planMove(p1.final, 1, -1);
    expect(p2.jumps).toEqual([]);
  });

  it('元件：li 以縣市 id 當 key、迭代四個縣市（不再以虛擬位置當 key、畫 7 張）', () => {
    const vue = readFileSync('app/components/04.manpower/ManpowerMaps.vue', 'utf8');
    const li = vue.match(/<li[\s\S]*?>/)![0];
    expect(li).toContain('v-for="(r, i) in regions"');
    expect(li).toContain(':key="r.id"');
    expect(vue).not.toMatch(/SPAN/);
  });
});

describe('事件委派', () => {
  const vue = readFileSync('app/components/04.manpower/ManpowerMaps.vue', 'utf8');
  const region = readFileSync('app/components/04.manpower/ManpowerMapsRegion.vue', 'utf8');

  it('鄉鎮 path 不綁任何事件，只帶 data-town 給委派用', () => {
    const path = region.match(/<path[\s\S]*?\/>/)![0];
    expect(path).not.toMatch(/@\w+|v-on:/);
    expect(path).toContain(':data-town="t.code"');
  });

  it('li 不綁事件；指標事件只在地圖帶上一處', () => {
    const li = vue.match(/<li[\s\S]*?>/)![0];
    expect(li).not.toMatch(/@\w+/);
    const strip = vue.match(/<div\s+ref="strip"[\s\S]*?>/)![0];
    for (const ev of ['@pointermove', '@pointerover', '@pointerleave', '@click']) expect(strip).toContain(ev);
  });

  it('彈出視窗位置不走 reactive（滑鼠移動不 re-render），也沒有同步量測的 watch', () => {
    const p = vue.match(/<p\s+v-if="popup"[\s\S]*?>/)![0];
    expect(p).not.toMatch(/:style|:class/);
    expect(vue).not.toMatch(/flush:\s*'post'/);
  });
});
