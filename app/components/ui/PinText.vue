<!--
  全螢幕 pin 住的段落：原地淡入 → 停留 → 原地淡出（設計師回饋：段落「置中原地淡入淡出」）。
  跑道貼頂才開始淡入、走完前淡出完，進場與退場時舞台都是透明的，內容看起來一直在畫面中央。
  blur：淡入的同時從模糊變清楚（02 超哥引言），進度到 clearAt 全清。
  接在另一段原地淡出的 pin 段落後面時，由 section 的 scss 把跑道往上疊一個視窗高（見 usePinFade）。
-->
<script setup lang="ts">
import { PIN_TEXT_TRACK } from '~/utils/scroll-timing';
import './PinText.scss';

const props = withDefaults(
  defineProps<{
    /** 跑道高度（vh）：pin 住的捲動距離是 trackVh − 100 */
    trackVh?: number;
    /** 跑道進度 0 → fadeInTo 淡入 */
    fadeInTo?: number;
    /** 跑道進度 fadeOutAt → 1 淡出 */
    fadeOutAt?: number;
    /** 內容隨捲動從模糊變清楚（引言） */
    blur?: boolean;
    maxBlur?: number;
    /** blur 模式：進度到此比例全清 */
    clearAt?: number;
  }>(),
  // 長度見 utils/scroll-timing.ts 的 SCROLL_TIMING.pinText
  {
    trackVh: PIN_TEXT_TRACK.trackVh,
    fadeInTo: PIN_TEXT_TRACK.fadeInTo,
    fadeOutAt: PIN_TEXT_TRACK.fadeOutAt,
    blur: false,
    maxBlur: 10,
    clearAt: PIN_TEXT_TRACK.clearAt,
  },
);

const root = ref<HTMLElement | null>(null);
const content = ref<HTMLElement | null>(null);

usePinFade(content, root, { fadeInTo: props.fadeInTo, fadeOutAt: props.fadeOutAt });

if (props.blur) {
  useScrollBlur(content, root, { maxBlur: props.maxBlur, start: 'top top', end: 'bottom bottom', clearAt: props.clearAt });
}
</script>

<template>
  <div ref="root" class="pin-text" :style="{ '--track': trackVh }">
    <div class="pin-text__stage">
      <div ref="content" class="pin-text__content"><slot /></div>
    </div>
  </div>
</template>
