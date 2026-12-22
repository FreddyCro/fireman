<!--
  04 分隊駐點的四縣市地圖（設計稿 pc 2423:5605、pad 2423:26598、mob 2423:16361；1218 版「修改｜四縣市地圖」調整順序）。
  由上而下：導言（接在內文後，像內文最後一段）→ 目前縣市的名稱、說明 → 滿版地圖帶 → 圖例（#142：圖例「下放」到地圖下方）。
  地圖帶輪播：中間那張全亮、左右 30%，左右箭頭切換，點旁邊的圖也能切；手機一張一個畫面寬，左右不露出鄰圖（#142）。
  循環輪播：最後一張的下一張接回第一張，兩側永遠有鄰圖、箭頭不停用。
  做法：pos 是不設上限的虛擬位置（目前縣市 = pos mod 4），只畫 pos 前後各 SPAN 張、以虛擬位置當 key；
  每張依「與 pos 的距離」平移，捲動時既有的圖各自滑動、畫面外的一端補新圖另一端移除，不會倒捲回第一張。
  地圖用鄉鎮界圖資畫（useTaiwanTowns），鄉鎮依火災通報數上色、疊消防分隊據點（資料在 utils/04.manpower/maps.ts，POC 先留空）。
  中間那張的鄉鎮可 hover／點擊，彈出鄉鎮名稱與通報數（設計註記 2477:7203）。
-->
<script setup lang="ts">
import { townsBbox, useTaiwanTowns } from '~/composables/04.manpower/useTaiwanTowns';
import { fitBox, project, viewBoxStr } from '~/utils/04.manpower/geo';
import { FIRE_COUNTS, FIRE_STATIONS, MAP_ARROW, REGION_START, REGIONS, fireColor } from '~/utils/04.manpower/maps';
import { mapPopupAction } from '~/utils/04.manpower/mapPopup';
import type { FireStation, RegionId } from '~/utils/04.manpower/maps';
import { gaClickMap, toTerm, type GAMapArea } from '~/utils/tracking-event';
import './ManpowerMaps.scss';

const props = defineProps<{
  data: {
    regions: Record<RegionId, { name: string; caption: string }>;
    /** 說明與圖例之間的導言（1203 設計師回饋新增） */
    intro: string;
    legend: { min: string; max: string; stations: string };
    popupCount: string;
    prev: string;
    next: string;
  };
}>();

const assetUrl = useAssetUrl();
const { locale } = useI18n();
/** 虛擬位置（不設上限）；目前縣市 = active */
const pos = ref(REGION_START);
const N = REGIONS.length;
const mod = (v: number) => ((v % N) + N) % N;
const active = computed(() => mod(pos.value));
/** 前後各畫幾張：±2 在 pc 1990px 以下的寬度都在畫面外，多一張給更寬的螢幕 */
const SPAN = 3;

// strip 在下面才宣告：用 getter，掛載時才讀
const towns = useTaiwanTowns(
  REGIONS.map((r) => r.county),
  () => strip.value,
);

const regions = computed(() =>
  REGIONS.map((r) => {
    const list = towns.value.filter((t) => t.county === r.county);
    const view = list.length ? fitBox(townsBbox(list), 0.04) : null;
    return {
      ...r,
      ...props.data.regions[r.id],
      viewBox: view ? viewBoxStr(view) : undefined,
      towns: list.map((t) => ({
        code: t.code,
        d: t.d,
        name: locale.value === 'en' ? t.nameEn : t.name,
        count: FIRE_COUNTS[t.code],
        fill: fireColor(FIRE_COUNTS[t.code]),
      })),
      // 據點畫成一條 path：每點一段零長度線段，配圓頭＋不縮放線寬，各斷點都是固定像素大小的圓
      pins: (FIRE_STATIONS as FireStation[])
        .filter((s) => s.county === r.county)
        .map((s) => {
          const [x, y] = project(s.lon, s.lat);
          return `M${x.toFixed(1)} ${y.toFixed(1)}h0`;
        })
        .join(''),
    };
  }),
);

/** 地圖帶上實際畫出的圖：虛擬位置 v、相對目前位置的距離 offset、對應的縣市 */
const slots = computed(() =>
  Array.from({ length: SPAN * 2 + 1 }, (_, k) => {
    const v = pos.value - SPAN + k;
    return { v, offset: v - pos.value, region: regions.value[mod(v)]! };
  }),
);

/** GA 的縣市 term：'newTaipei' → 'new_taipei' */
const regionTerm = (i: number) => toTerm(REGIONS[mod(i)]!.id);

/** 往前／往後走 step 張（循環）；area 是 GA 記錄的切換方式 */
const go = (step: number, area: Exclude<GAMapArea, 'town'>) => {
  pos.value += step;
  popup.value = null;
  gaClickMap(area, regionTerm(pos.value));
};

/**
 * 點鄉鎮：只有中間那張會彈出人數，並擋住冒泡（不然 li 會當成點地圖）。
 * 旁邊的圖不擋，讓 click 冒泡到 li 去切換 —— 原本寫成 @click.stop 會無條件擋掉，
 * 點在縣市形狀上（旁邊的圖大部分面積）就切不過去。
 */
function onTownClick(e: MouseEvent, offset: number, t: { code: string; name: string; count?: number }) {
  if (offset !== 0) return;
  e.stopPropagation();
  showPopup(e as PointerEvent, t);
  gaClickMap('town', regionTerm(pos.value));
}

// ── 彈出視窗：hover（滑鼠）或點擊（觸控）鄉鎮時出現在指標旁 ──
const strip = ref<HTMLElement | null>(null);
const popup = ref<{ code: string; text: string; x: number; y: number } | null>(null);

function showPopup(e: PointerEvent, t: { code: string; name: string; count?: number }) {
  const box = strip.value?.getBoundingClientRect();
  if (!box) return;
  const count = t.count == null ? '' : `｜${props.data.popupCount.replace('{count}', String(t.count))}`;
  popup.value = { code: t.code, text: `${t.name}${count}`, x: e.clientX - box.left, y: e.clientY - box.top };
}

// 滑鼠 hover 顯示／移出隱藏；觸控只看 click，pointerleave 不隱藏，否則點一下會閃（#142，見 mapPopup.ts）
function onTownHover(e: PointerEvent, offset: number, t: { code: string; name: string; count?: number }) {
  if (offset !== 0) return;
  const type = e.type === 'pointerenter' ? 'enter' : 'move';
  if (mapPopupAction({ type, pointerType: e.pointerType }) === 'show') showPopup(e, t);
}

function hidePopup(e: PointerEvent) {
  if (mapPopupAction({ type: 'leave', pointerType: e.pointerType }) === 'hide') popup.value = null;
}

// 地圖帶是 overflow: hidden，彈出視窗不能超出：左右夾在帶內（留 8px），上方放不下就改放指標下方。
// 寬高要等畫出來才量得到，先隱藏、量完再顯示（flush: post）
const popupEl = ref<HTMLElement | null>(null);
const POPUP_GAP = 12;
const POPUP_EDGE = 8;
const popupPos = ref<{ left: number; top: number; below: boolean } | null>(null);
watch(
  popup,
  (p) => {
    const el = popupEl.value;
    const w = strip.value?.clientWidth ?? 0;
    if (!p || !el) return (popupPos.value = null);
    const half = el.offsetWidth / 2;
    const left = Math.min(Math.max(p.x, half + POPUP_EDGE), Math.max(half + POPUP_EDGE, w - half - POPUP_EDGE));
    const below = p.y - el.offsetHeight - POPUP_GAP < POPUP_EDGE;
    popupPos.value = { left, top: p.y, below };
  },
  { flush: 'post' },
);
</script>

<template>
  <div class="mp-maps">
    <!-- 導言（四縣市共用）：設計稿排在內文最後一段的位置，在縣市名稱之前 -->
    <p class="mp-maps__intro">{{ data.intro }}</p>

    <figure class="mp-maps__figure">
      <figcaption class="mp-maps__head">
        <!-- 四個縣市的名稱＋說明疊在同一格，高度取最長的，切換時下方不跳動 -->
        <div class="mp-maps__regions" aria-live="polite">
          <div
            v-for="(r, i) in regions"
            :key="r.id"
            class="mp-maps__region"
            :class="{ 'mp-maps__region--active': i === active }"
            :aria-hidden="i !== active"
          >
            <p class="mp-maps__name">{{ r.name }}</p>
            <p v-if="r.caption" class="mp-maps__caption">{{ r.caption }}</p>
          </div>
        </div>
      </figcaption>

      <!-- 點中間鄉鎮的 click 會擋住冒泡；其他地方（空白、旁邊的圖、箭頭）的 click 關掉彈出視窗（觸控靠這個關） -->
      <div ref="strip" class="mp-maps__strip" @pointerleave="hidePopup" @click="popup = null">
        <ul class="mp-maps__list">
          <li
            v-for="{ v, offset, region: r } in slots"
            :key="v"
            class="mp-maps__item"
            :class="{ 'mp-maps__item--active': offset === 0 }"
            :style="{ '--o': offset }"
            :aria-hidden="offset !== 0"
            @click="offset !== 0 && go(offset, 'side')"
          >
            <svg
              v-if="r.viewBox"
              class="mp-maps__svg"
              :viewBox="r.viewBox"
              preserveAspectRatio="xMidYMid meet"
              role="img"
              :aria-label="r.name"
            >
              <path
                v-for="t in r.towns"
                :key="t.code"
                class="mp-maps__town"
                :class="{ 'mp-maps__town--hover': popup?.code === t.code }"
                :d="t.d"
                :style="{ fill: t.fill }"
                @pointerenter="onTownHover($event, offset, t)"
                @pointermove="onTownHover($event, offset, t)"
                @pointerleave="hidePopup"
                @click="onTownClick($event, offset, t)"
              />
              <!-- 據點：白邊＋灰點（同圖例） -->
              <path class="mp-maps__pin mp-maps__pin--ring" :d="r.pins" />
              <path class="mp-maps__pin" :d="r.pins" />
            </svg>
          </li>
        </ul>

        <p
          v-if="popup"
          ref="popupEl"
          class="mp-maps__popup"
          :class="{ 'mp-maps__popup--below': popupPos?.below }"
          :style="{ left: `${popupPos?.left ?? popup.x}px`, top: `${popup.y}px`, visibility: popupPos ? undefined : 'hidden' }"
        >
          {{ popup.text }}
        </p>

        <button
          type="button"
          class="mp-maps__arrow mp-maps__arrow--prev"
          :aria-label="data.prev"
          @click="go(-1, 'arrow')"
        >
          <img :src="assetUrl(MAP_ARROW)" alt="" width="17" height="18" />
        </button>
        <button
          type="button"
          class="mp-maps__arrow mp-maps__arrow--next"
          :aria-label="data.next"
          @click="go(1, 'arrow')"
        >
          <img :src="assetUrl(MAP_ARROW)" alt="" width="17" height="18" />
        </button>
      </div>

      <p class="mp-maps__legend">
        <span class="mp-maps__legend-scale">
          <span>{{ data.legend.min }}</span>
          <span class="mp-maps__legend-bar" aria-hidden="true" />
          <span>{{ data.legend.max }}</span>
        </span>
        <span class="mp-maps__legend-station">
          <span class="mp-maps__legend-dot" aria-hidden="true" />
          {{ data.legend.stations }}
        </span>
      </p>
    </figure>
  </div>
</template>
