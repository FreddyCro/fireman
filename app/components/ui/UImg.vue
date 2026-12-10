<!--
  單張點陣圖＋webp fallback（參考 udn-75 UPic 的 <picture> 寫法）。
  src 寫 fallback 檔名（/img/....jpg / .png），webp 由 webpOf() 推；瀏覽器支援 webp 就用 <source>，否則用 <img> 的原格式。
  其餘屬性（class、alt、loading、style、data-*）全部給 <img>，<picture> 是 display: contents，不影響原本版面。
  有裝置版本（_pc / _pad / _mob）的圖用 UPic。
-->
<script setup lang="ts">
import { webpOf } from '~/utils/webp';
import './UImg.scss';

defineOptions({ inheritAttrs: false });

const props = defineProps<{ src: string }>();

const assetUrl = useAssetUrl();
const webp = computed(() => webpOf(props.src));

/** 父層要拿 <img> 元素（例如 GSAP 動畫）時用 */
const img = ref<HTMLImageElement | null>(null);
defineExpose({ img });
</script>

<template>
  <picture class="u-img">
    <source v-if="webp !== src" :srcset="assetUrl(webp)" type="image/webp" />
    <img ref="img" v-bind="$attrs" :src="assetUrl(src)" />
  </picture>
</template>
