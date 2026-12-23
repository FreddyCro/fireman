<!--
  04 分隊駐點的四縣市地圖（設計稿 pc 2423:5605、pad 2423:26598、mob 2423:16361；1218 版「修改｜四縣市地圖」調整順序）。
  由上而下：導言（接在內文後，像內文最後一段）→ 目前縣市的名稱、說明 → 滿版地圖帶 → 圖例（#142：圖例「下放」到地圖下方）。
  地圖帶輪播：中間那張全亮、左右 30%，左右箭頭切換，點旁邊的圖也能切；手機一張一個畫面寬，左右不露出鄰圖（#142）。
  循環輪播：最後一張的下一張接回第一張，兩側永遠有鄰圖、箭頭不停用。

  效能（1223 設計師回報 Chrome／iPhone 13 mini 點擊卡頓、閃爍；護欄測試在 test/manpower-maps.spec.ts）：
  - 圖資是 build 前預先投影＋簡化好的靜態檔（scripts/manpower-maps.mjs → app/assets/data/manpower-maps.json），
    不在瀏覽器解 TopoJSON；path 總字元數約為原本的 1/14。
  - 四個縣市各一張 SVG、key＝縣市 id，切換只改 --o（與目前位置的距離），不卸載重掛（原本以虛擬位置當 key、畫 7 張，
    每次切換都要建新 SVG 並重新點陣化，就是閃爍的來源）。位置規則見 utils/04.manpower/mapCarousel.ts。
  - 單張 SVG 是子元件（ManpowerMapsRegion），彈出視窗狀態只傳給中間那張；事件在地圖帶上用一個 listener 委派。
  - 滑鼠在同一個鄉鎮裡移動不觸發 re-render，只在 rAF 裡改彈出視窗的位置。
  - 指標進入地圖帶（或按下、focus）時才把地圖升成合成層（will-change），過場結束、指標離開後拿掉。
  地圖鄉鎮依火災通報數上色、疊消防分隊據點（資料在 utils/04.manpower/maps.ts）。
  中間那張的鄉鎮可 hover／點擊，彈出鄉鎮名稱與通報數（設計註記 2477:7203）。
-->
<script setup lang="ts">
import { FIRE_COUNTS, FIRE_STATIONS, MAP_ARROW, REGION_START, REGIONS, fireColor } from '~/utils/04.manpower/maps';
import { mapPopupAction } from '~/utils/04.manpower/mapPopup';
import { mod, pinsPath, planMove, regionOffsets } from '~/utils/04.manpower/mapCarousel';
import type { MapShapes } from '~/utils/04.manpower/mapCarousel';
import type { FireStation, RegionId } from '~/utils/04.manpower/maps';
import { gaClickMap, toTerm, type GAMapArea } from '~/utils/tracking-event';
import { whenNear } from '~/utils/whenNear';
import ManpowerMapsRegion from './ManpowerMapsRegion.vue';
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
const N = REGIONS.length;
/** 虛擬位置（不設上限）；目前縣市 = active */
const pos = ref(REGION_START);
const active = computed(() => mod(pos.value, N));
/** 過場時間（同 ManpowerMaps.scss 的 $mp-fade-slow） */
const MOVE_MS = 600;

// ── 圖資：接近畫面才載（動態 import 獨立成一包），SSR 時地圖是空的 ──
const strip = ref<HTMLElement | null>(null);
const shapes = shallowRef<MapShapes | null>(null);
let disposed = false;
onMounted(async () => {
  if (strip.value) await whenNear(strip.value);
  if (disposed) return;
  const data = await import('~/assets/data/manpower-maps.json');
  if (!disposed) shapes.value = data.default as unknown as MapShapes;
});

/** 鄉鎮 TOWNCODE → 彈出視窗要的名稱、通報數（四縣市共用一張表，TOWNCODE 不重複） */
const townInfo = computed(() => {
  const map = new Map<string, { name: string; count?: number }>();
  for (const r of Object.values(shapes.value?.regions ?? {})) {
    for (const t of r.towns) map.set(t.code, { name: locale.value === 'en' ? t.nameEn : t.name, count: FIRE_COUNTS[t.code] });
  }
  return map;
});

// 只依圖資、文案變動；切換（pos）與彈出視窗不會讓它重算，子元件的 props 也就不變、不 re-render
const regions = computed(() =>
  REGIONS.map((r) => {
    const copy = props.data.regions[r.id];
    const shape = shapes.value?.regions[r.county];
    if (!shape) return { ...r, ...copy, shape: null };
    return {
      ...r,
      ...copy,
      shape: {
        name: copy.name,
        viewBox: shape.viewBox.join(' '),
        towns: shape.towns.map((t) => ({ code: t.code, d: t.d, fill: fireColor(FIRE_COUNTS[t.code]) })),
        pins: pinsPath(
          shape,
          (FIRE_STATIONS as FireStation[]).filter((s) => s.county === r.county),
        ),
      },
    };
  }),
);

// ── 輪播位置：每個縣市一張，--o ＝ 與目前位置的距離 ──
// 一開始往左（−1）：第四張停在右邊 +2，第一次按「下一張」不必 jump
let target = regionOffsets(pos.value, N, -1);
const offsets = shallowRef(target);
/** 這一幀關掉 transition、瞬間移到進場那一側的縣市（下一幀再補間到定位） */
const jumping = shallowRef<number[]>([]);
let jumpRaf = 0;

/** GA 的縣市 term：'newTaipei' → 'new_taipei' */
const regionTerm = (i: number) => toTerm(REGIONS[mod(i, N)]!.id);

/** 往前／往後走 step 張（循環）；area 是 GA 記錄的切換方式 */
function go(step: number, area: Exclude<GAMapArea, 'town'>) {
  arm();
  pos.value += step;
  hidePopup();
  const plan = planMove(target, pos.value, step);
  target = plan.final;
  cancelAnimationFrame(jumpRaf);
  offsets.value = plan.staged;
  jumping.value = plan.jumps;
  if (plan.jumps.length) {
    // 兩層 rAF：第一層還在同一幀（樣式未計算），第二層才是下一幀，jump 的位置已經套用過
    jumpRaf = requestAnimationFrame(() => {
      jumpRaf = requestAnimationFrame(() => {
        jumping.value = [];
        offsets.value = plan.final;
      });
    });
  }
  scheduleDisarm();
  gaClickMap(area, regionTerm(pos.value));
}

// ── 合成層：指標在地圖帶上（或按下、focus）到過場結束後一小段時間，地圖帶上的圖 will-change: transform ──
// 進場前就升好層、點陣化一次，過場時只做合成；平常不佔圖層記憶體
const hot = ref(false);
let inside = false;
let focused = false;
let disarmTimer: ReturnType<typeof setTimeout> | undefined;
function arm() {
  clearTimeout(disarmTimer);
  hot.value = true;
}
function scheduleDisarm(delay = MOVE_MS + 400) {
  clearTimeout(disarmTimer);
  disarmTimer = setTimeout(() => {
    if (!inside && !focused) hot.value = false;
  }, delay);
}
function onStripEnter(e: PointerEvent) {
  if (e.pointerType === 'mouse') inside = true;
  arm();
}
function onFocusIn() {
  focused = true;
  arm();
}
function onFocusOut() {
  focused = false;
  scheduleDisarm();
}

// ── 彈出視窗：hover（滑鼠）或點擊（觸控）鄉鎮時出現在指標旁（顯示／隱藏規則見 mapPopup.ts） ──
// 只有「換了鄉鎮」才改 reactive 狀態（父層＋中間那張各 re-render 一次）；同一個鄉鎮裡移動只在 rAF 裡改位置
const popup = shallowRef<{ code: string; text: string } | null>(null);
const popupEl = ref<HTMLElement | null>(null);
const POPUP_GAP = 12;
const POPUP_EDGE = 8;
let pointer = { x: 0, y: 0 };
let placeRaf = 0;

function showPopup(code: string, e: MouseEvent) {
  pointer = { x: e.clientX, y: e.clientY };
  if (popup.value?.code !== code) {
    const t = townInfo.value.get(code);
    const count = t?.count == null ? '' : `｜${props.data.popupCount.replace('{count}', String(t.count))}`;
    popup.value = { code, text: `${t?.name ?? ''}${count}` };
  }
  // 位置在 rAF 裡算：Vue 已經把新的文字 patch 上去，量尺寸只會跟著這一幀本來就要做的 layout
  if (!placeRaf) placeRaf = requestAnimationFrame(placePopup);
}

function hidePopup() {
  popup.value = null;
}

// 地圖帶是 overflow: hidden，彈出視窗不能超出：左右夾在帶內（留 8px），上方放不下就改放指標下方
function placePopup() {
  placeRaf = 0;
  const el = popupEl.value;
  const box = strip.value?.getBoundingClientRect();
  if (!el || !box) return;
  const x = pointer.x - box.left;
  const y = pointer.y - box.top;
  const half = el.offsetWidth / 2;
  const left = Math.min(Math.max(x, half + POPUP_EDGE), Math.max(half + POPUP_EDGE, box.width - half - POPUP_EDGE));
  el.style.left = `${left}px`;
  el.style.top = `${y}px`;
  el.classList.toggle('mp-maps__popup--below', y - el.offsetHeight - POPUP_GAP < POPUP_EDGE);
  el.style.visibility = '';
}

/** 事件委派：指標下的鄉鎮（只算中間那張） */
function townAt(e: Event): string | null {
  const el = (e.target as Element | null)?.closest?.('[data-town]');
  if (!el?.closest('.mp-maps__item--active')) return null;
  return el.getAttribute('data-town');
}

function onPointerMove(e: PointerEvent) {
  const code = townAt(e);
  if (code) {
    const type = popup.value?.code === code ? 'move' : 'enter';
    if (mapPopupAction({ type, pointerType: e.pointerType }) === 'show') showPopup(code, e);
  } else if (popup.value && mapPopupAction({ type: 'leave', pointerType: e.pointerType }) === 'hide') {
    // 滑鼠移出鄉鎮（到空白處、旁邊的圖）
    hidePopup();
  }
}

function onStripLeave(e: PointerEvent) {
  inside = false;
  scheduleDisarm();
  if (mapPopupAction({ type: 'leave', pointerType: e.pointerType }) === 'hide') hidePopup();
}

/**
 * 點中間那張的鄉鎮：彈出人數；點旁邊的圖：切過去；其他地方（空白）：關掉彈出視窗（觸控靠這個關）。
 * 箭頭有自己的 click。
 */
function onStripClick(e: MouseEvent) {
  const target = e.target as Element;
  if (target.closest('.mp-maps__arrow')) return;
  const code = townAt(e);
  if (code) {
    if (mapPopupAction({ type: 'tap' }) === 'show') showPopup(code, e);
    gaClickMap('town', regionTerm(pos.value));
    return;
  }
  if (mapPopupAction({ type: 'dismiss' }) === 'hide') hidePopup();
  const li = target.closest<HTMLElement>('.mp-maps__item');
  const offset = li ? offsets.value[Number(li.dataset.region)] : 0;
  if (offset) go(offset, 'side');
}

onBeforeUnmount(() => {
  disposed = true;
  cancelAnimationFrame(jumpRaf);
  cancelAnimationFrame(placeRaf);
  clearTimeout(disarmTimer);
});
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

      <!-- 指標事件都委派在地圖帶上（不綁在每條 path）。pointerover：指標沒動、但底下換了鄉鎮（切換後、圖資剛載入）也要更新 -->
      <div
        ref="strip"
        class="mp-maps__strip"
        @pointerenter="onStripEnter"
        @pointerdown="arm"
        @pointerover="onPointerMove"
        @pointermove="onPointerMove"
        @pointerleave="onStripLeave"
        @click="onStripClick"
        @focusin="onFocusIn"
        @focusout="onFocusOut"
      >
        <ul class="mp-maps__list" :class="{ 'mp-maps__list--hot': hot }">
          <li
            v-for="(r, i) in regions"
            :key="r.id"
            class="mp-maps__item"
            :class="{ 'mp-maps__item--active': offsets[i] === 0, 'mp-maps__item--jump': jumping.includes(i) }"
            :style="{ '--o': offsets[i] }"
            :data-region="i"
            :aria-hidden="offsets[i] !== 0"
          >
            <ManpowerMapsRegion v-if="r.shape" :region="r.shape" :hover="offsets[i] === 0 ? (popup?.code ?? null) : null" />
          </li>
        </ul>

        <!-- 位置（left/top、--below）由 placePopup 直接寫，不走 reactive，滑鼠移動時不 re-render -->
        <p v-if="popup" ref="popupEl" class="mp-maps__popup" style="visibility: hidden">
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
