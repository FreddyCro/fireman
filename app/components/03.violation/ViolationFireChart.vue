<!--
  03 工廠、倉庫火災件數捲動動畫（pc、pad、mob 共用；設計稿與時間軸見 utils/03.violation/fireChart.ts）。
  跑道 sticky 100svh，舞台是該斷點的設計 frame（1280／768／414 × 720），依視窗等比縮小。
  前後都是一般捲動的段落，舞台不做原地淡入淡出：帶著設計稿 1 捲上來、帶著最後一幕捲走。
  點、長條用 Canvas 畫，文字留在 HTML 跟著同一套座標。
-->
<script setup lang="ts">
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { gsap } from 'gsap';
import type { Copy } from '~/composables/useCopy';
import {
  CHART,
  chartPan,
  clamp01,
  COLOR,
  countsAt,
  drawFireChart,
  LABEL_GAP,
  labelX,
  LAYOUTS_BY_LANG,
  lerp,
  PERIODS,
  SERIES,
  snapReduced,
  stateAt,
  titleShift,
  TRACK_VH,
  valueH,
  VALUES,
  yearX,
  YEARS,
  type LayoutId,
} from '~/utils/03.violation/fireChart';
import { createCountFormat, formatDiff } from '~/utils/chart-format';
import { PC_BREAKPOINTS, TABLET_BREAKPOINTS } from '~/utils/constants';
import { watchViewport } from '~/utils/paper-scroll/viewport';
import './ViolationFireChart.scss';

const props = defineProps<{ copy: Copy['violation']['chart'] }>();

const { locale } = useI18n();
// 數字中英文都千分位（#131：2,947件）；formatter 建一次，fmt 每次捲動會呼叫好幾次
const formatter = computed(() => createCountFormat(locale.value));
const fmt = (n: number) => formatter.value(n);

const track = ref<HTMLElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const stage = ref<HTMLElement | null>(null);
const noteEl = ref<HTMLElement | null>(null);
// 解除鎖定後下方訪談段落往上接：資料來源底緣 → 段落 40px（1210 設計回饋，見 usePinTail）
const { tailStyle } = usePinTail(stage, noteEl);
const progress = ref(0);
// GA section_view：舞台被 pin，進度過 10% 才算看到圖表（見 useGaViewAt）
useGaViewAt(progress, 'violation_firechart', 0.1);
const scale = ref(1);
const reduced = ref(false);
// SSR 先用 pc，掛載後依視窗寬切換
const layoutId = ref<LayoutId>('pc');
// 版面依語系：1223 設計回饋稿中英文的字級、標題行數不同，設計稿 1、2 的上下位置也不同（見 LAYOUTS_BY_LANG）
const L = computed(() => LAYOUTS_BY_LANG[locale.value === 'en' ? 'en' : 'zh'][layoutId.value]);
const pos = computed(() => (reduced.value ? snapReduced(progress.value) : progress.value));
const state = computed(() => stateAt(pos.value));

// ── 標題：設計稿 1–3 在點陣上方，→ 4 移到圖表上方（以下緣定位，英文多行時往上長）；中文 pc、pad 同時由置中移到靠左 ──
const titleStyle = computed(() => {
  const { title, frame } = L.value;
  const move = state.value.titleMove;
  return {
    left: `${title.x}px`,
    width: title.centered ? 'max-content' : `${title.w}px`,
    bottom: `${frame.h - lerp(title.bottom.compare, title.bottom.chart, move)}px`,
    transform: titleShift(L.value, move),
  };
});

// ── 設計稿 1、2 的年份（增加到一半時交叉淡換）與標籤 ──
const swap = computed(() => clamp01((state.value.grow - 0.4) / 0.2));
// 增減（#132 英文稿 (Up 1,390)）：數字下一行，數到近 10 年才淡入（同 02 圖表）
const diffOpacity = computed(() => clamp01((state.value.grow - 0.8) / 0.2));
const labels = computed(() => {
  const counts = countsAt(state.value.grow);
  const [before, after] = PERIODS;
  return SERIES.map((id) => ({
    id,
    name: props.copy[id].label,
    count: props.copy[id].count.replace('{n}', fmt(counts[id])),
    diff: formatDiff(after[id] - before[id], props.copy.diff, fmt),
    x: labelX(L.value, id),
  }));
});

// ── 設計稿 4、5 的座標軸；mob 長條長到右緣後整張圖往左平移 ──
const ticks = Array.from({ length: CHART.maxValue / CHART.tickStep + 1 }, (_, k) => ({
  v: k * CHART.tickStep,
  y: CHART.base - valueH(k * CHART.tickStep),
}));
const years = YEARS.map((y, i) => ({ y, x: yearX(i) }));
const pan = computed(() => chartPan(L.value, state.value.bars));

// ── 量尺寸：舞台依視窗縮放，Canvas 依實際像素出圖 ──
let dpr = 1;
// 由 watchViewport 呼叫（debounce；觸控裝置上網址列伸縮這種只有高度變的 resize 不算）
function measure() {
  const w = window.innerWidth;
  layoutId.value = w >= PC_BREAKPOINTS ? 'pc' : w >= TABLET_BREAKPOINTS ? 'pad' : 'mob';
  const { frame } = L.value;
  scale.value = Math.min(1, window.innerHeight / frame.h, w / frame.w);
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (!canvas.value) return;
  // 尺寸沒變就不重設（重設會重新配置、清空畫布）
  const cw = Math.round(frame.w * scale.value * dpr);
  const ch = Math.round(frame.h * scale.value * dpr);
  if (canvas.value.width !== cw || canvas.value.height !== ch) {
    canvas.value.width = cw;
    canvas.value.height = ch;
    drawnKey = '';
  }
  schedule();
}

let raf = 0;
/** 上次畫的版面與 canvas 用到的狀態；只有 DOM 文字在變時不必重畫 */
let drawnKey = '';
function draw() {
  raf = 0;
  const ctx = canvas.value?.getContext('2d');
  if (!ctx) return;
  const s = state.value;
  const key = `${layoutId.value}|${s.grow}|${s.collapse}|${s.enlarge}|${s.align}|${s.bars}`;
  if (key === drawnKey) return;
  drawnKey = key;
  const k = scale.value * dpr;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.clearRect(0, 0, L.value.frame.w, L.value.frame.h);
  drawFireChart(ctx, L.value, state.value, 1 / k);
}
function schedule() {
  if (!raf) raf = requestAnimationFrame(draw);
}
watch(pos, schedule);

let st: ScrollTrigger | null = null;
let stopWatch: (() => void) | null = null;
onMounted(() => {
  reduced.value = matchMedia('(prefers-reduced-motion: reduce)').matches;
  gsap.registerPlugin(ScrollTrigger);
  st = ScrollTrigger.create({
    trigger: track.value,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (self) => (progress.value = self.progress),
    onRefresh: (self) => (progress.value = self.progress),
  });
  stopWatch = watchViewport(measure);
});
onBeforeUnmount(() => {
  stopWatch?.();
  st?.kill();
  st = null;
  cancelAnimationFrame(raf);
});
</script>

<template>
  <div class="violation-fire-chart" :style="tailStyle">
    <div ref="track" class="violation-fire-chart__track" :style="{ '--track': TRACK_VH }">
      <div ref="stage" class="violation-fire-chart__stage">
        <div
          class="violation-fire-chart__frame"
          :style="{ width: `${L.frame.w}px`, height: `${L.frame.h}px`, '--scale': scale }"
        >
          <canvas ref="canvas" class="violation-fire-chart__canvas" aria-hidden="true" />

          <!-- 標題：全程同一句 -->
          <p
            class="violation-fire-chart__title"
            :style="titleStyle"
            aria-hidden="true"
          >
            {{ copy.title }}
          </p>

          <!-- 設計稿 1、2：年份、數量 -->
          <div class="violation-fire-chart__compare" :style="{ opacity: state.compareOpacity }" aria-hidden="true">
            <p class="violation-fire-chart__period" :style="{ top: `${L.periodTop}px` }">
              <span :style="{ opacity: 1 - swap }">{{ copy.periods[0] }}</span>
              <span :style="{ opacity: swap }">{{ copy.periods[1] }}</span>
            </p>
            <p
              v-for="l in labels"
              :key="l.id"
              class="violation-fire-chart__label"
              :style="{ top: `${L.dotsBottom + LABEL_GAP}px`, left: `${l.x}px` }"
            >
              <span class="violation-fire-chart__name">{{ l.name }}</span
              ><span class="violation-fire-chart__value">{{ l.count }}</span
              ><span class="violation-fire-chart__diff" :style="{ opacity: diffOpacity }">{{ l.diff }}</span>
            </p>
          </div>

          <!-- 設計稿 4、5：22 年長條圖的框（長條在 Canvas）。座標軸、年份跟著長條平移；標題、圖例、資料來源不動（#133） -->
          <div class="violation-fire-chart__chart" :style="{ opacity: state.chartOpacity }" aria-hidden="true">
            <!-- 圖例放在平移的 plot 外面，mob 平移時固定在內文欄左緣（位置同 plot 的左上角） -->
            <p class="violation-fire-chart__legend" :style="{ left: `${L.chart.x}px`, top: `${L.chart.top}px` }">
              <span
                v-for="id in SERIES"
                :key="id"
                class="violation-fire-chart__legend-item"
                :style="{ '--swatch': COLOR[id] }"
              >
                {{ copy[id].legend }}
              </span>
            </p>
            <div
              class="violation-fire-chart__plot"
              :style="{
                left: `${L.chart.x}px`,
                top: `${L.chart.top}px`,
                width: `${CHART.w}px`,
                transform: `translateX(${-pan}px)`,
              }"
            >
              <span
                v-for="t in ticks"
                :key="t.v"
                class="violation-fire-chart__tick"
                :class="{ 'violation-fire-chart__tick--zero': !t.v }"
                :style="{ top: `${t.y}px`, right: `${CHART.w - CHART.tickRight}px` }"
              >
                {{ t.v }}
              </span>
              <span
                v-for="y in years"
                :key="y.y"
                class="violation-fire-chart__year"
                :style="{ left: `${y.x}px`, top: `${CHART.yearY}px` }"
              >
                {{ y.y }}
              </span>
            </div>
            <p
              ref="noteEl"
              class="violation-fire-chart__note"
              :style="{
                left: `${L.chart.x}px`,
                top: `${L.chart.top + CHART.noteTop}px`,
                width: `${L.frame.w - L.chart.x * 2}px`,
              }"
            >
              {{ copy.source }}
            </p>
          </div>

          <!-- 給螢幕閱讀器 -->
          <div class="violation-fire-chart__sr">
            <p>{{ copy.title }}</p>
            <p>{{ copy.alt }}</p>
            <p v-for="(period, k) in copy.periods" :key="period">
              {{ period }}: {{ copy.factory.legend }} {{ fmt(PERIODS[k]!.factory) }}, {{ copy.warehouse.legend }}
              {{ fmt(PERIODS[k]!.warehouse) }}
            </p>
            <ul>
              <li v-for="(y, i) in YEARS" :key="y">
                {{ y }}: {{ copy.factory.legend }} {{ VALUES.factory[i] }}, {{ copy.warehouse.legend }}
                {{ VALUES.warehouse[i] }}
              </li>
            </ul>
            <p>{{ copy.source }}</p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
