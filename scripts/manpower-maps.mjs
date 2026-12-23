// 04 四縣市地圖（ManpowerMaps.vue）的靜態圖資：預先投影成設計座標並簡化
// 用法：node scripts/manpower-maps.mjs [--tolerance 0.5] [--grid 0.5] [--dry | --check]
//   --dry：只印統計不寫檔；--check：與 repo 裡的輸出檔比對，不同就 exit 1（test/manpower-maps.spec.ts 用，防止圖資與腳本脫節）
//
// 輸入：app/assets/data/tw-towns-full.json（鄉鎮界 TopoJSON，屏東 zoom in 也用這份，不動它）
// 輸出：app/assets/data/manpower-maps.json
//
// 做法：
// 1. 只取屏東、新北、桃園、台中的鄉鎮；投影同 app/utils/04.manpower/geo.ts（經度 × cos 23.7°，1 度 ＝ 1000，Y 向下）。
// 2. 每個縣市照原本元件的算法框 viewBox（全解析度 bbox、邊距 4%），再整張縮放到 pc 地圖框 620×500 的「設計 px」：
//    座標原點移到 viewBox 左上角，viewBox 變成 0 0 w h，pc 上 1 單位 ＝ 1 CSS px（pad、mob 只會更小）。
// 3. 在 TopoJSON 的 arc 層做 Douglas–Peucker：相鄰鄉鎮共用同一條 arc，簡化後邊界仍完全貼合、不會有縫或重疊。
//    arc 的兩端（三個以上鄉鎮交會的點）一律保留。
// 4. 座標對齊到 grid（預設 0.5 px）後輸出相對座標 path（m／l 省略重複指令字母）。
//
// 據點不在這裡：元件用輸出的 origin／scale 把 manpower-stations.json 的經緯度換算到同一套座標，
// 據點資料改了不必重跑本腳本；只有鄉鎮界、REGIONS 或地圖框尺寸改了才要重跑。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(root, 'app/assets/data/tw-towns-full.json');
const OUT = path.join(root, 'app/assets/data/manpower-maps.json');

/** 四縣市（同 app/utils/04.manpower/maps.ts 的 REGIONS） */
const COUNTIES = ['10013', '65000', '68000', '66000'];
/** pc 單張地圖框（ManpowerMaps.scss 的 --item × 地圖帶高） */
const FRAME = [620, 500];
/** viewBox 邊距（較長邊的比例，同元件原本的 fitBox(…, 0.04)） */
const PAD = 0.04;

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? Number(process.argv[i + 1]) : def;
};
const TOLERANCE = arg('tolerance', 0.5);
const GRID = arg('grid', 0.5);
const DRY = process.argv.includes('--dry');
const CHECK = process.argv.includes('--check');

const K = Math.cos((23.7 * Math.PI) / 180);
const project = (lon, lat) => [lon * K * 1000, -lat * 1000];

const topo = JSON.parse(fs.readFileSync(SRC, 'utf8'));
const { scale: [sx, sy], translate: [tx, ty] } = topo.transform;

/** 解碼 arc（差分＋量化）→ 投影座標 */
const arcsProjected = topo.arcs.map((arc) => {
  let x = 0;
  let y = 0;
  return arc.map(([dx, dy]) => {
    x += dx;
    y += dy;
    return project(x * sx + tx, y * sy + ty);
  });
});

const arcIndex = (i) => (i < 0 ? ~i : i);
const ringsOf = (g) => (g.type === 'Polygon' ? g.arcs : g.type === 'MultiPolygon' ? g.arcs.flat() : []);

// ── Douglas–Peucker（端點保留；封閉 arc 先在離起點最遠處切成兩段）──
function segDist2([px, py], [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const ex = ax + t * dx - px;
  const ey = ay + t * dy - py;
  return ex * ex + ey * ey;
}

function dp(pts, tol2) {
  if (pts.length <= 2) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let max = 0;
    let idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = segDist2(pts[i], pts[a], pts[b]);
      if (d > max) {
        max = d;
        idx = i;
      }
    }
    if (idx > 0 && max > tol2) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

function simplifyArc(pts, tol) {
  const tol2 = tol * tol;
  const [x0, y0] = pts[0];
  const [xn, yn] = pts[pts.length - 1];
  if (pts.length > 3 && x0 === xn && y0 === yn) {
    let far = 1;
    let max = 0;
    pts.forEach(([x, y], i) => {
      const d = (x - x0) ** 2 + (y - y0) ** 2;
      if (d > max) {
        max = d;
        far = i;
      }
    });
    return [...dp(pts.slice(0, far + 1), tol2), ...dp(pts.slice(far), tol2).slice(1)];
  }
  return dp(pts, tol2);
}

/** 原始 arc 上每個點到簡化後折線的最大距離（量化前），回報用 */
function maxDeviation(orig, simp) {
  let max = 0;
  let j = 0;
  // 簡化後的點是原始點的子集（同一個物件）且順序相同：p 落在 simp[j]～simp[j+1] 之間
  for (const p of orig) {
    if (p === simp[j + 1]) {
      j++;
      continue;
    }
    if (j + 1 >= simp.length) continue;
    const d = Math.sqrt(segDist2(p, simp[j], simp[j + 1]));
    if (d > max) max = d;
  }
  return max;
}

const snap = (v) => Math.round(v / GRID) * GRID;
// 0.5 grid 的值最多 1 位小數；用 Number 去掉多餘的 0
const num = (v) => String(Number(v.toFixed(2)));
/** 相對座標的數字串：負號本身就能分隔，正數前補空白 */
const pair = (dx, dy) => `${num(dx)}${dy < 0 ? '' : ' '}${num(dy)}`;

const allTowns = topo.objects.towns.geometries;
const regions = {};
const report = [];

for (const county of COUNTIES) {
  const geoms = allTowns.filter((g) => g.properties.COUNTYCODE === county);
  const used = new Set(geoms.flatMap((g) => ringsOf(g).flat().map(arcIndex)));

  // 全解析度 bbox（同 geo.ts 的 bboxOf）→ viewBox（同 fitBox）
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const i of used) {
    for (const [x, y] of arcsProjected[i]) {
      b[0] = Math.min(b[0], x);
      b[1] = Math.min(b[1], y);
      b[2] = Math.max(b[2], x);
      b[3] = Math.max(b[3], y);
    }
  }
  const m = Math.max(b[2] - b[0], b[3] - b[1]) * PAD;
  const vb = { x: b[0] - m, y: b[1] - m, w: b[2] - b[0] + 2 * m, h: b[3] - b[1] + 2 * m };
  const k = Math.min(FRAME[0] / vb.w, FRAME[1] / vb.h);
  const toDesign = ([x, y]) => [(x - vb.x) * k, (y - vb.y) * k];

  // 每條 arc：轉設計座標 → 簡化 → 對齊 grid（共用 arc 只算一次，兩側鄉鎮拿到同一串點）
  const simplified = new Map();
  let ptsBefore = 0;
  let ptsAfter = 0;
  let worst = 0;
  for (const i of used) {
    const orig = arcsProjected[i].map(toDesign);
    const simp = simplifyArc(orig, TOLERANCE);
    worst = Math.max(worst, maxDeviation(orig, simp));
    ptsBefore += orig.length;
    ptsAfter += simp.length;
    simplified.set(i, simp.map(([x, y]) => [snap(x), snap(y)]));
  }

  // 把 arc 串成環（反向 arc 倒過來接，接點重複的那一點去掉）
  const ringPoints = (ring) => {
    const out = [];
    for (const ai of ring) {
      const pts = simplified.get(arcIndex(ai));
      const seq = ai < 0 ? pts.slice().reverse() : pts;
      out.push(...(out.length ? seq.slice(1) : seq));
    }
    // 對齊後相鄰重複的點去掉；首尾相同由 z 閉合
    const dedup = out.filter((p, j) => j === 0 || p[0] !== out[j - 1][0] || p[1] !== out[j - 1][1]);
    const last = dedup[dedup.length - 1];
    if (dedup.length > 1 && last[0] === dedup[0][0] && last[1] === dedup[0][1]) dedup.pop();
    return dedup;
  };

  let dropped = 0;
  const towns = geoms.map((g) => {
    let d = '';
    let cur = [0, 0];
    for (const ring of ringsOf(g)) {
      const pts = ringPoints(ring);
      // 簡化後不到三個點（比 1 px 還小的小島）就不畫
      if (pts.length < 3) {
        dropped++;
        continue;
      }
      // 每個環以 m 開頭（第一個環的 m 等同絕對座標，因為起點是 0,0）
      d += `${d ? 'm' : 'M'}${pair(pts[0][0] - cur[0], pts[0][1] - cur[1])}l`;
      for (let j = 1; j < pts.length; j++) {
        const s = pair(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]);
        d += j > 1 && !s.startsWith('-') ? ` ${s}` : s;
      }
      d += 'z';
      // z 之後目前點回到環的起點
      cur = pts[0];
    }
    const p = g.properties;
    return { code: p.TOWNCODE, name: p.TOWNNAME, nameEn: p.TOWNENG, d };
  });

  regions[county] = {
    viewBox: [0, 0, Number((vb.w * k).toFixed(2)), Number((vb.h * k).toFixed(2))],
    // 投影座標 → 設計座標：((x − origin[0]) × scale, (y − origin[1]) × scale)，給據點換算
    origin: [Number(vb.x.toFixed(4)), Number(vb.y.toFixed(4))],
    scale: Number(k.toFixed(6)),
    towns,
  };
  report.push({
    county,
    towns: towns.length,
    points: `${ptsBefore} → ${ptsAfter}`,
    chars: towns.reduce((s, t) => s + t.d.length, 0),
    maxDevPx: Number(worst.toFixed(3)),
    droppedRings: dropped,
  });
}

const json = JSON.stringify({ tolerance: TOLERANCE, grid: GRID, frame: FRAME, regions });
if (CHECK) {
  const same = fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8').trim() === json;
  console.log(same ? 'manpower-maps.json is up to date' : 'manpower-maps.json is stale: run node scripts/manpower-maps.mjs');
  process.exit(same ? 0 : 1);
}
console.table(report);
console.log(`path chars total: ${report.reduce((s, r) => s + r.chars, 0)}; file: ${json.length} bytes`);
if (!DRY) {
  fs.writeFileSync(OUT, `${json}\n`);
  console.log(`wrote ${path.relative(root, OUT)}`);
}
