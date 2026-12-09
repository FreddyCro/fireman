// 04 人力吃緊：載入台灣鄉鎮市區界 TopoJSON，轉成投影後的 SVG path。
// 圖資：app/assets/data/tw-towns-full.json（取自 livable-city sources/tw-towns-full.json，內政部國土測繪中心鄉鎮市區界線簡化版）。
// POC 階段先放完整台灣；資料確定後改成 build 時只留屏東、新北、桃園、台中並預先投影（temp/manpower-map-data-plan.md）。
// 只在瀏覽器載入（onMounted，可再等元素接近畫面），動態 import 讓 500 KB 的圖資獨立成一包、不進主程式；SSR 時地圖是空的。
import type { Geometry } from 'geojson';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { bboxOf, pathOf } from '~/utils/04.manpower/geo';
import type { Bbox } from '~/utils/04.manpower/geo';
import { whenNear } from '~/utils/whenNear';

export interface TownShape {
  code: string;
  county: string;
  name: string;
  nameEn: string;
  d: string;
  bbox: Bbox;
  geometry: Geometry;
}

let topology: Promise<Topology> | null = null;

/** 圖資只載一次（兩個地圖元件共用） */
function loadTopology() {
  topology ??= import('~/assets/data/tw-towns-full.json').then((mod) => mod.default as unknown as Topology);
  return topology;
}

/**
 * 只解碼、投影指定縣市的鄉鎮：全台約 368 個鄉鎮，實際只用到 4 個縣市。
 * 先在 TopoJSON 層挑出這些縣市的 geometry 再 feature()，其他鄉鎮的 arcs 不必解碼、不必組 path 字串。
 */
async function loadTowns(countyCodes: string[]): Promise<TownShape[]> {
  const [{ feature }, topo] = await Promise.all([import('topojson-client'), loadTopology()]);
  const all = topo.objects.towns as GeometryCollection<Record<string, string>>;
  const picked: GeometryCollection<Record<string, string>> = {
    ...all,
    geometries: all.geometries.filter((g: { properties?: Record<string, string> | null }) =>
      countyCodes.includes(g.properties?.COUNTYCODE ?? ''),
    ),
  };
  const fc = feature(topo, picked) as unknown as GeoJSON.FeatureCollection<Geometry>;
  return fc.features.map((f) => {
    const p = f.properties as Record<string, string>;
    return {
      code: p.TOWNCODE!,
      county: p.COUNTYCODE!,
      name: p.TOWNNAME!,
      nameEn: p.TOWNENG!,
      d: pathOf(f.geometry),
      bbox: bboxOf([f.geometry]),
      geometry: f.geometry,
    };
  });
}

/**
 * 取指定縣市的鄉鎮（掛載後才有值）。
 * near：地圖所在的元素；給了就等它接近畫面（前後 1.5 個視窗高）才載圖資，
 * 不在首屏跟 Hero 的素材搶頻寬與主執行緒（04 段在頁面很下面）。
 */
export function useTaiwanTowns(countyCodes: string[], near?: MaybeRefOrGetter<Element | null | undefined>) {
  const towns = shallowRef<TownShape[]>([]);
  let disposed = false;
  onMounted(async () => {
    const el = toValue(near);
    if (el) await whenNear(el);
    if (disposed) return;
    const list = await loadTowns(countyCodes);
    if (!disposed) towns.value = list;
  });
  onBeforeUnmount(() => {
    disposed = true;
  });
  return towns;
}

/** 多個鄉鎮合起來的 bbox */
export function townsBbox(towns: TownShape[]): Bbox {
  return towns.reduce<Bbox>(
    (b, t) => [Math.min(b[0], t.bbox[0]), Math.min(b[1], t.bbox[1]), Math.max(b[2], t.bbox[2]), Math.max(b[3], t.bbox[3])],
    [Infinity, Infinity, -Infinity, -Infinity],
  );
}
