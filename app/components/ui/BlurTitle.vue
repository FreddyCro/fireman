<!--
  滾動 blur 大標：大標是 SVG（文字已轉圖），從 blur(maxBlur) 隨捲動清晰到 blur(0)。
  svg 沒給（如該語系還沒有正式稿）就直接渲染 alt 文字，一樣 blur。
  svgNarrow 有給時，pc 斷點以下改用它（如 03 大標 mob／pad 是直書、pc 是橫書）。
  svgMob 有給時，tablet 斷點以下再改用它（如 04 英文版 mob 另有一張）；不給就沿用 svgNarrow。
  natural：大標 SVG 照檔案本身的尺寸顯示（02、03 章節標題：pc 高 120、pad 直書寬 150、mob 直書寬 120），不撐滿欄寬。

  兩種模式：
  ・預設：元件進入視窗（start）到 end 之間完成清晰。
  ・pin：外層 trackVh 高的跑道、內層 sticky 100svh 置中，原地淡入 → 停留 → 原地淡出（usePinFade），
    淡入的同時從模糊變清楚，進度到 clearAt 全清；往回捲會反向。
    根元素的 data-anchor-at 是「大標完整顯示」的跑道進度，漢堡選單（AppMenuAnchor）跳到這裡。
    enterEarly（03、04 大標）：不等跑道貼頂，上一段內容的底緣捲到視窗 SCROLL_TIMING.titleEnterLine（一半）就開始淡入、
    變清楚，舞台邊往上滑邊淡入、貼頂後 pin 住（舞台在跑道裡、跑道在上一段下方，不會和上一段重疊）；淡入、全清長度不變，
    停留、淡出、跑道長度都不變。
  prefers-reduced-motion 時不做動畫、直接清晰。
-->
<script setup lang="ts">
import { PC_BREAKPOINTS, TABLET_BREAKPOINTS } from '~/utils/constants';
import { enterLeadPx, PIN_TITLE_TRACK, prevContentOf, SCROLL_TIMING } from '~/utils/scroll-timing';
import './BlurTitle.scss';

const props = withDefaults(
  defineProps<{
    /** 大標 SVG 路徑（站台根目錄寫法，如 /img/no-trapped/title-zh.svg）；空字串＝改渲染 alt 文字 */
    svg?: string;
    /** pc 斷點以下用的 SVG（直書版）；空字串＝各斷點都用 svg */
    svgNarrow?: string;
    /** tablet 斷點以下用的 SVG；空字串＝沿用 svgNarrow */
    svgMob?: string;
    /** 大標文字，給 <img alt> 與 SEO 用 */
    alt: string;
    /** 標題標籤 */
    tag?: 'h1' | 'h2' | 'h3';
    /** 起始模糊半徑（px） */
    maxBlur?: number;
    /** 預設模式：ScrollTrigger 的 start / end（相對元件本身） */
    start?: string;
    end?: string;
    /** pin 模式：100svh pin 住、依跑道進度 blur */
    pin?: boolean;
    /** SVG 照檔案原尺寸顯示（不撐滿欄寬） */
    natural?: boolean;
    /** pin 模式的跑道高度（vh） */
    trackVh?: number;
    /** pin 模式：跑道進度到此比例時全清 */
    clearAt?: number;
    /** pin 模式：跑道進度 0 → fadeInTo 淡入 */
    fadeInTo?: number;
    /** pin 模式：跑道進度 fadeOutAt → 1 淡出 */
    fadeOutAt?: number;
    /** pin 模式：上一段內容底緣捲到視窗 titleEnterLine 就開始進場（不等跑道貼頂） */
    enterEarly?: boolean;
  }>(),
  {
    svg: '',
    svgNarrow: '',
    svgMob: '',
    tag: 'h2',
    maxBlur: 10,
    start: 'top 85%',
    end: 'center 50%',
    pin: false,
    natural: false,
    enterEarly: false,
    // pin 模式的長度見 utils/scroll-timing.ts 的 SCROLL_TIMING.pinTitle
    trackVh: PIN_TITLE_TRACK.trackVh,
    clearAt: PIN_TITLE_TRACK.clearAt,
    fadeInTo: PIN_TITLE_TRACK.fadeInTo,
    fadeOutAt: PIN_TITLE_TRACK.fadeOutAt,
  },
);

const assetUrl = useAssetUrl();
const root = ref<HTMLElement | null>(null);
const stage = ref<HTMLElement | null>(null);
const img = ref<HTMLElement | null>(null);

// enterEarly：跑道上緣在視窗頂往下「視窗高 × titleEnterLine ＋ 上一段內容底緣到跑道的距離」時開始，
// 也就是上一段內容底緣剛好捲到 titleEnterLine 那條線
const lead =
  props.pin && props.enterEarly
    ? () => {
        const el = root.value;
        const prev = el && prevContentOf(el);
        if (!el || !prev) return 0;
        const gap = el.getBoundingClientRect().top - prev.getBoundingClientRect().bottom;
        return enterLeadPx(window.innerHeight, SCROLL_TIMING.titleEnterLine, gap);
      }
    : undefined;

// pin：跑道從貼頂（enterEarly 提前 lead）到貼底、進度到 clearAt 全清；預設：元件本身從 start 到 end
useScrollBlur(
  img,
  root,
  props.pin
    ? { maxBlur: props.maxBlur, start: 'top top', end: 'bottom bottom', clearAt: props.clearAt, lead }
    : { maxBlur: props.maxBlur, start: props.start, end: props.end },
);
if (props.pin) usePinFade(stage, root, { fadeInTo: props.fadeInTo, fadeOutAt: props.fadeOutAt, lead });

/** 全清之後、開始淡出之前的中點 */
const anchorAt = props.pin ? (props.clearAt + props.fadeOutAt) / 2 : undefined;
</script>

<template>
  <div
    ref="root"
    class="blur-title"
    :class="{ 'blur-title--pin': pin, 'blur-title--natural': natural }"
    :style="pin ? { '--track': trackVh } : undefined"
    :data-anchor-at="anchorAt"
  >
    <div ref="stage" class="blur-title__stage">
      <component :is="tag" class="blur-title__title">
        <picture v-if="svg">
          <source v-if="svgMob" :media="`(max-width: ${TABLET_BREAKPOINTS - 0.02}px)`" :srcset="assetUrl(svgMob)" />
          <source v-if="svgNarrow" :media="`(max-width: ${PC_BREAKPOINTS - 0.02}px)`" :srcset="assetUrl(svgNarrow)" />
          <img ref="img" class="blur-title__img" :src="assetUrl(svg)" :alt="alt" />
        </picture>
        <span v-else ref="img" class="blur-title__text">{{ alt }}</span>
      </component>
    </div>
  </div>
</template>
