// 04 四縣市地圖（ManpowerMaps.vue）的輪播位置與靜態圖資換算，抽出來給測試用
//
// 每個縣市固定一張 SVG（key＝縣市 id），切換時只改 --o（與目前位置的距離），不卸載、不重掛：
// 目前那張 0、左右 ±1，第四個縣市停在 ±2（畫面外），停哪一側看上一次往哪走（往右走 → 停左邊 −2，往左走 → 停右邊 +2），
// 讓剛滑出去的那張沿原方向離開。
// 下一次要從另一側進場時（例如連按兩次往右：停在 −2 的那張要從右邊 +1 進來），直接改 --o 會從左邊橫越整個畫面，
// 所以先瞬間移到進場那一側（jump，關掉 transition），下一幀再滑到定位（planMove）。
import type { ViewBox } from './geo';
import { project } from './geo';

/** 循環取餘數（負數也落在 0～n−1） */
export const mod = (v: number, n: number) => ((v % n) + n) % n;

/**
 * 每個縣市（REGIONS 的順序）相對目前位置的距離。
 * pos：不設上限的虛擬位置（目前縣市＝pos mod n）；dir：上一次移動的方向（1 往右／下一張、−1 往左）。
 */
export function regionOffsets(pos: number, n: number, dir: 1 | -1): number[] {
  return Array.from({ length: n }, (_, i) => {
    const d = mod(i - pos, n);
    // 正對面（n 為偶數時距離剛好 n/2）的那張停在剛離開的那一側
    if (d * 2 === n) return dir > 0 ? -d : d;
    return d > n / 2 ? d - n : d;
  });
}

export interface MovePlan {
  /** 這一幀要套的 --o：需要 jump 的那張先放在進場那一側 */
  staged: number[];
  /** 下一幀的 --o（最終位置） */
  final: number[];
  /** 這一幀要關掉 transition 的縣市（REGIONS 索引） */
  jumps: number[];
}

/**
 * 從 prev 走 step 張。位移超過 |step| 的那張（從畫面另一側繞回來）要先 jump 到 final＋step 那一側，
 * 下一幀再補間到 final。
 */
export function planMove(prev: number[], pos: number, step: number): MovePlan {
  const n = prev.length;
  const final = regionOffsets(pos, n, step > 0 ? 1 : -1);
  const jumps: number[] = [];
  const staged = final.map((o, i) => {
    if (Math.abs(o - prev[i]!) <= Math.abs(step)) return o;
    jumps.push(i);
    return o + Math.sign(step);
  });
  return { staged, final, jumps };
}

/** scripts/manpower-maps.mjs 產生的 app/assets/data/manpower-maps.json */
export interface MapTownShape {
  code: string;
  name: string;
  nameEn: string;
  /** 設計座標的 path（相對座標，0.5 px 格點） */
  d: string;
}
export interface MapRegionShape {
  /** [0, 0, w, h]，設計座標（pc 地圖框 620×500 的 CSS px） */
  viewBox: [number, number, number, number];
  /** 投影座標 → 設計座標：((x − origin[0]) × scale, (y − origin[1]) × scale) */
  origin: [number, number];
  scale: number;
  towns: MapTownShape[];
}
export interface MapShapes {
  tolerance: number;
  grid: number;
  frame: [number, number];
  regions: Record<string, MapRegionShape>;
}

export const regionViewBox = (r: MapRegionShape): ViewBox => {
  const [x, y, w, h] = r.viewBox;
  return { x, y, w, h };
};

/** 經緯度 → 該縣市的設計座標 */
export function toDesign(r: MapRegionShape, lon: number, lat: number): [number, number] {
  const [x, y] = project(lon, lat);
  return [(x - r.origin[0]) * r.scale, (y - r.origin[1]) * r.scale];
}

/** 據點畫成一條 path：每點一段零長度線段，配圓頭＋不縮放線寬，各斷點都是固定像素大小的圓 */
export function pinsPath(r: MapRegionShape, stations: { lon: number; lat: number }[]): string {
  return stations
    .map((s) => {
      const [x, y] = toDesign(r, s.lon, s.lat);
      return `M${x.toFixed(1)} ${y.toFixed(1)}h0`;
    })
    .join('');
}
