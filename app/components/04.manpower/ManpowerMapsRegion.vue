<!--
  04 四縣市地圖的單張縣市 SVG（ManpowerMaps.vue 用，樣式在 ManpowerMaps.scss）。
  拆成子元件是為了效能：父層的 pos（切換）、彈出視窗狀態改變時，props 沒變的這幾張不必重新 patch 一百多條 path。
  hover 只有中間那張會拿到值，其他張永遠是 null。
  事件不綁在 path 上：父層在地圖帶上用一個 listener 委派，靠 data-town 找鄉鎮。
-->
<script setup lang="ts">
defineProps<{
  region: {
    name: string;
    viewBox: string;
    towns: { code: string; d: string; fill: string }[];
    pins: string;
  };
  /** 目前 hover／點開的鄉鎮 TOWNCODE（只有中間那張會給） */
  hover: string | null;
}>();
</script>

<template>
  <svg class="mp-maps__svg" :viewBox="region.viewBox" preserveAspectRatio="xMidYMid meet" role="img" :aria-label="region.name">
    <path
      v-for="t in region.towns"
      :key="t.code"
      class="mp-maps__town"
      :class="{ 'mp-maps__town--hover': hover === t.code }"
      :data-town="t.code"
      :d="t.d"
      :style="{ fill: t.fill }"
    />
    <!-- 據點：白邊＋灰點（同圖例） -->
    <path class="mp-maps__pin mp-maps__pin--ring" :d="region.pins" />
    <path class="mp-maps__pin" :d="region.pins" />
  </svg>
</template>
