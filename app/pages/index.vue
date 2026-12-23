<script setup lang="ts">
// 03 之後延後 hydration：HTML 照常完整輸出，JS 等接近畫面才跑（提早量與換語言時的例外見 utils/lazy-sections.ts）
import { markSectionHydrated, sectionHydrateOptions } from '~/utils/lazy-sections';

const lazy = sectionHydrateOptions();
</script>

<template>
  <div>
    <!-- 01 -->
    <Hero />

    <!-- 02：無人受困的火場 -->
    <NoTrapped />

    <!-- 03：工安違法事實 -->
    <LazyViolation :hydrate-on-visible="lazy" @hydrated="markSectionHydrated('violation')" />

    <!-- 04：人力吃緊 -->
    <LazyManpower :hydrate-on-visible="lazy" @hydrated="markSectionHydrated('manpower')" />

    <!-- 05 -->
    <LazyEnding :hydrate-on-visible="lazy" @hydrated="markSectionHydrated('ending')" />
  </div>
</template>
