<script setup lang="ts">
// 03 之後延後 hydration：HTML 照常完整輸出，JS 等接近畫面才跑（提早量與換語言、重新整理、hash 的例外見 utils/lazy-sections.ts）
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { LAZY_SECTIONS, markSectionHydrated, sectionHydrateOptions, type LazySection } from '~/utils/lazy-sections';

// 各 section 自己的選項：重新整理、hash 進站時只有目標和它上方的一開始就 hydrate（plugins/qa-scroll.client.ts）
const lazy = Object.fromEntries(LAZY_SECTIONS.map((id) => [id, sectionHydrateOptions(id)])) as Record<LazySection, IntersectionObserverInit>;

// hydrate 時才建的 ScrollTrigger 是照當下捲動位置單獨量的，讀者已經在 section 裡時會量偏；
// 等 mounted 的量測（tail 等）跑完，整頁重算一次。refresh(true)：0.2 秒防抖合併、讀者正在捲動就等捲完（見 utils/lazy-sections.ts）
function onHydrated(id: LazySection) {
  markSectionHydrated(id);
  void nextTick(() => requestAnimationFrame(() => ScrollTrigger.refresh(true)));
}
</script>

<template>
  <div>
    <!-- 01 -->
    <Hero />

    <!-- 02：無人受困的火場 -->
    <NoTrapped />

    <!-- 03：工安違法事實 -->
    <LazyViolation :hydrate-on-visible="lazy.violation" @hydrated="onHydrated('violation')" />

    <!-- 04：人力吃緊 -->
    <LazyManpower :hydrate-on-visible="lazy.manpower" @hydrated="onHydrated('manpower')" />

    <!-- 05 -->
    <LazyEnding :hydrate-on-visible="lazy.ending" @hydrated="onHydrated('ending')" />
  </div>
</template>
