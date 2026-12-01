<!--
  03 工廠、倉庫火災件數：pc 版捲動動畫（模擬稿，照 02 NoTrappedFireChart 的量化排列；平板、手機沿用 ui/PinChart）。
  跑道 sticky 100svh，舞台是 1280×720 的設計座標，依視窗高度等比縮小。
  前後都是一般捲動的段落，舞台不做原地淡入淡出：帶著設計稿 1 捲上來、帶著設計稿 5 捲走。
  點、長條用 Canvas 畫，文字留在 HTML 跟著同一套座標；時間軸與版面在 utils/03.violation/fireChart.ts。
-->
<script setup lang="ts">
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { gsap } from 'gsap';
import {
  CHART,
  clamp01,
  COLOR,
  countsAt,
  drawFireChart,
  FRAME,
  labelX,
  PERIODS,
  SERIES,
  snapReduced,
  stateAt,
  TEXT_TOP,
  TRACK_VH,
  valueH,
  VALUES,
  yearX,
  YEARS,
} from '~/utils/03.violation/fireChart';
import { PC_BREAKPOINTS } from '~/utils/constants';
import './ViolationFireChart.scss';

const props = defineProps<{
  copy: {
    periods: string[];
    factory: { label: string; count: string };
    warehouse: { label: string; count: string };
    diff: string;
  };
  /** 設計稿 1、2 的標題（沿用 PinChart 兩張的標題）；最後一幕的長條圖用第二個 */
  titles: [string, string];
  /** 最後一幕長條圖的圖例（沿用 PinChart 第二張的圖例） */
  legend: Record<'factory' | 'warehouse', string>;
  alt: string;
  /** 資料來源（03 稿上沒有註解，只有這一行） */
  source: string;
}>();

const { locale } = useI18n();
// 中文稿數字不分位（2947件），英文用千分位
const fmt = (n: number, sign = false) =>
  new Intl.NumberFormat(locale.value === 'en' ? 'en-US' : 'zh-TW', {
    useGrouping: locale.value === 'en',
    signDisplay: sign ? 'always' : 'auto',
  }).format(n);

const track = ref<HTMLElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const progress = ref(0);
const scale = ref(1);
const reduced = ref(false);
const pos = computed(() => (reduced.value ? snapReduced(progress.value) : progress.value));
const state = computed(() => stateAt(pos.value));

// ── 設計稿 1、2 的文字 ──
const swap = computed(() => clamp01((state.value.grow - 0.4) / 0.2));
const diffOpacity = computed(() => clamp01((state.value.grow - 0.8) / 0.2));
const labels = computed(() => {
  const counts = countsAt(state.value.grow);
  const [before, after] = PERIODS;
  return SERIES.map((id) => ({
    id,
    label: props.copy[id].label,
    count: props.copy[id].count.replace('{n}', fmt(counts[id])),
    diff: props.copy.diff.replace('{d}', fmt(after[id] - before[id], true)),
    x: labelX(id),
  }));
});

// ── 設計稿 5 的座標軸 ──
const ticks = Array.from({ length: CHART.maxValue / CHART.tickStep + 1 }, (_, k) => ({
  v: k * CHART.tickStep,
  y: CHART.base - valueH(k * CHART.tickStep),
}));
const years = YEARS.map((y, i) => ({ y, x: yearX(i) }));

// ── 量尺寸：舞台依視窗高度縮放，Canvas 依實際像素出圖 ──
let dpr = 1;
function measure() {
  scale.value = Math.min(1, window.innerHeight / FRAME.h, window.innerWidth / FRAME.w);
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (!canvas.value) return;
  canvas.value.width = Math.round(FRAME.w * scale.value * dpr);
  canvas.value.height = Math.round(FRAME.h * scale.value * dpr);
  schedule();
}

let raf = 0;
function draw() {
  raf = 0;
  const ctx = canvas.value?.getContext('2d');
  if (!ctx) return;
  const k = scale.value * dpr;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.clearRect(0, 0, FRAME.w, FRAME.h);
  drawFireChart(ctx, state.value, 1 / k);
}
function schedule() {
  if (!raf) raf = requestAnimationFrame(draw);
}
watch(pos, schedule);

// 只有 pc 才動（平板、手機這個元件被藏起來）
let mq: MediaQueryList | null = null;
let st: ScrollTrigger | null = null;
function setup() {
  if (st || !mq?.matches) return;
  gsap.registerPlugin(ScrollTrigger);
  st = ScrollTrigger.create({
    trigger: track.value,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (self) => (progress.value = self.progress),
    onRefresh: (self) => (progress.value = self.progress),
  });
  measure();
}
function teardown() {
  st?.kill();
  st = null;
}
const onMq = () => (mq?.matches ? setup() : teardown());

onMounted(() => {
  reduced.value = matchMedia('(prefers-reduced-motion: reduce)').matches;
  mq = matchMedia(`(min-width: ${PC_BREAKPOINTS}px)`);
  mq.addEventListener('change', onMq);
  window.addEventListener('resize', measure);
  setup();
});
onBeforeUnmount(() => {
  mq?.removeEventListener('change', onMq);
  window.removeEventListener('resize', measure);
  teardown();
  cancelAnimationFrame(raf);
});
</script>

<template>
  <div class="violation-fire-chart">
    <div ref="track" class="violation-fire-chart__track" :style="{ '--track': TRACK_VH }">
      <div class="violation-fire-chart__stage">
        <div
          class="violation-fire-chart__frame"
          :style="{ width: `${FRAME.w}px`, height: `${FRAME.h}px`, '--scale': scale }"
        >
          <canvas ref="canvas" class="violation-fire-chart__canvas" aria-hidden="true" />

          <!-- 設計稿 1、2：數量對比 -->
          <div class="violation-fire-chart__compare" :style="{ opacity: state.compareOpacity }" aria-hidden="true">
            <p class="violation-fire-chart__title" :style="{ top: `${TEXT_TOP.title}px` }">
              <span :style="{ opacity: 1 - swap }">{{ titles[0] }}</span>
              <span :style="{ opacity: swap }">{{ titles[1] }}</span>
            </p>
            <p class="violation-fire-chart__period" :style="{ top: `${TEXT_TOP.period}px` }">
              <span :style="{ opacity: 1 - swap }">{{ copy.periods[0] }}</span>
              <span :style="{ opacity: swap }">{{ copy.periods[1] }}</span>
            </p>
            <p
              v-for="l in labels"
              :key="l.id"
              class="violation-fire-chart__label"
              :style="{ top: `${TEXT_TOP.labels}px`, left: `${l.x}px` }"
            >
              {{ l.label }}<br />{{ l.count
              }}<span class="violation-fire-chart__diff" :style="{ opacity: diffOpacity, '--diff': diffOpacity }">{{
                l.diff
              }}</span>
            </p>
          </div>

          <!-- 設計稿 4、5：22 年長條圖的框（長條在 Canvas） -->
          <div
            class="violation-fire-chart__chart"
            :style="{ left: `${CHART.x}px`, top: `${CHART.y}px`, width: `${CHART.w}px`, opacity: state.chartOpacity }"
            aria-hidden="true"
          >
            <p class="violation-fire-chart__chart-title">{{ titles[1] }}</p>
            <p class="violation-fire-chart__legend" :style="{ top: `${CHART.legendTop}px` }">
              <span
                v-for="id in SERIES"
                :key="id"
                class="violation-fire-chart__legend-item"
                :style="{ '--swatch': COLOR[id] }"
              >
                {{ legend[id] }}
              </span>
            </p>
            <span
              v-for="t in ticks"
              :key="t.v"
              class="violation-fire-chart__tick"
              :style="{ top: `${t.y}px` }"
            >
              {{ t.v }}
            </span>
            <span
              v-for="y in years"
              :key="y.y"
              class="violation-fire-chart__year"
              :style="{ left: `${y.x}px`, top: `${CHART.yearTop}px` }"
            >
              {{ y.y }}
            </span>
            <p class="violation-fire-chart__note" :style="{ top: `${CHART.noteTop}px` }">{{ source }}</p>
          </div>

          <!-- 給螢幕閱讀器 -->
          <div class="violation-fire-chart__sr">
            <p>{{ alt }}</p>
            <p v-for="(period, k) in copy.periods" :key="period">
              {{ period }}: {{ copy.factory.label }} {{ fmt(PERIODS[k]!.factory) }}, {{ copy.warehouse.label }}
              {{ fmt(PERIODS[k]!.warehouse) }}
            </p>
            <ul>
              <li v-for="(y, i) in YEARS" :key="y">
                {{ y }}: {{ copy.factory.label }} {{ VALUES.factory[i] }}, {{ copy.warehouse.label }}
                {{ VALUES.warehouse[i] }}
              </li>
            </ul>
            <p>{{ source }}</p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
