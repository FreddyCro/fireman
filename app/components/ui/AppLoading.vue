<!--
  開場 Loading（設計師回饋 1222 第 123 列，Figma「修改｜增加 Loading畫面」）：滿版黑底，正中央「Loading N%」。
  - 百分比：hero 首屏的圖（1-1～1-3，見 utils/paper-scroll/assets.ts loadingGate）載完幾個（useLoading，由 hero 的 PaperStage 回報）。
    原本照設計註記等到標題影片（100% ＝ 載到「標題動畫」），1223 改成不等影片：影片被 iOS 擋住時會卡到保險絲，
    影片改在背景載、沒到時畫 poster（architecture/2026-12-23-hero-video-loading-design.md）。數字用 stepDisplay 平滑追上去。
  - 到 100% 停 LOADING_HOLD_MS 再淡出 LOADING_FADE_MS。淡出一開始就解鎖捲動。
  - prerender 的 HTML 就帶著這個畫面（JS 到之前不先露出內容）；捲動鎖用 CSS :has()，不必等 JS。
  - 保險絲 LOADING_MAX_WAIT_MS：hero 沒回報或素材卡住時自動放行。
  - 只跑一次：放行後 hero 跨斷點重掛會重新回報 0%，不再理會。
-->
<script setup lang="ts">
import {
  LOADING_FADE_MS,
  LOADING_HOLD_MS,
  LOADING_MAX_WAIT_MS,
  loadingPercent,
  stepDisplay,
} from '~/utils/loading';

const { state } = useLoading();

/** shown：還在畫面上；out：淡出中（已解鎖捲動） */
const shown = ref(true);
const out = ref(false);
const display = ref(0);
let forced = false;

const target = () => (forced ? 100 : loadingPercent(state.value.done, state.value.total));
const finished = () => forced || state.value.finished;

let raf = 0;
let last = 0;
const timers: ReturnType<typeof setTimeout>[] = [];

const dismiss = () => {
  timers.push(
    setTimeout(() => {
      out.value = true;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      timers.push(setTimeout(() => (shown.value = false), reduce ? 0 : LOADING_FADE_MS));
    }, LOADING_HOLD_MS),
  );
};

const frame = (now: number) => {
  const dt = last ? Math.min(100, now - last) : 16;
  last = now;
  display.value = stepDisplay(display.value, target(), dt);
  if (display.value >= 100 && finished()) {
    dismiss();
    return;
  }
  raf = requestAnimationFrame(frame);
};

onMounted(() => {
  raf = requestAnimationFrame(frame);
  timers.push(setTimeout(() => (forced = true), LOADING_MAX_WAIT_MS));
});

onBeforeUnmount(() => {
  cancelAnimationFrame(raf);
  timers.forEach(clearTimeout);
});

const percent = computed(() => Math.floor(display.value));

// 沒有 JS 時不擋：藏起畫面、還原捲動
useHead({
  noscript: [{ textContent: '<style>.app-loading{display:none!important}html,body{overflow:auto!important}</style>' }],
});
</script>

<template>
  <div
    v-if="shown"
    class="app-loading"
    :class="{ 'app-loading--lock': !out, 'app-loading--out': out }"
    role="progressbar"
    aria-label="Loading"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-valuenow="percent"
  >
    <p class="app-loading__text">Loading {{ percent }}%</p>
  </div>
</template>

<style lang="scss">
// 蓋在 header（NmdHeader 9998、進度條 9999）上面，選單（NmdMenu 99998）下面
.app-loading {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: #000;
  transition: opacity 0.4s ease; // = LOADING_FADE_MS

  &--out {
    opacity: 0;
    pointer-events: none;
  }

  // 稿：#FFFFFF、Noto Sans Regular、24／36，中英文版都寫英文
  &__text {
    margin: 0;
    color: #fff;
    font-family: $font-body;
    font-size: 24px;
    font-weight: 400;
    line-height: 36px;
    font-variant-numeric: tabular-nums; // 數字跳動時寬度不變，字不會左右晃
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
}

// 載入中鎖住捲動：用 :has() 讓 prerender 的 HTML 一進站就鎖，不必等 JS；
// scrollbar-gutter 保留捲軸寬度，解鎖時版面不會左右跳（也不會讓寬度判斷跨斷點）
html:has(.app-loading--lock) {
  overflow: hidden;
  scrollbar-gutter: stable;

  body {
    overflow: hidden;
  }
}
</style>
