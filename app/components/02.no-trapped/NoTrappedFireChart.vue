<!--
  02 重大火災 vs 殉職人數捲動動畫，pc／pad／mob 共用（pc 設計稿 CH 2726:218165；pad、mob 照 03 圖表的規則延伸，見 utils）。
  跑道 sticky 100svh，舞台是該斷點的設計 frame（1280／768／414 × 720），依視窗等比縮小。
  舞台頭尾原地淡入、淡出（時間軸的 enter／exit 段），前後接的都是原地淡入淡出的段落（NoTrapped.scss 的 __chain）。
  點、長條、折線用 Canvas 畫（3 萬多顆點），文字留在 HTML 跟著同一套座標；
  時間軸與版面在 utils/02.no-trapped/fireChart.ts。
-->
<script setup lang="ts">
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { gsap } from "gsap";
import {
  buildFireDots,
  CHART,
  chartPan,
  clamp01,
  countsAt,
  createFireField,
  deathH,
  DEATHS,
  drawFireChart,
  FIRES,
  LAYOUTS,
  lerp,
  PERIODS,
  snapReduced,
  stateAt,
  TRACK_VH,
  YEARS,
} from "~/utils/02.no-trapped/fireChart";
import type {
  FireDots,
  FireField,
  LayoutId,
} from "~/utils/02.no-trapped/fireChart";
import { PC_BREAKPOINTS, TABLET_BREAKPOINTS } from "~/utils/constants";
import { watchViewport } from "~/utils/paper-scroll/viewport";
import "./NoTrappedFireChart.scss";

const props = defineProps<{
  copy: {
    title: string;
    periods: string[];
    fires: { label: string; count: string };
    deaths: { label: string; count: string };
    diff: string;
    chartTitle: string;
    legend: { fires: string; deaths: string };
  };
  alt: string;
  note: string;
  source: string;
}>();

const { locale } = useI18n();
// 中文稿數字不分位（35085件），英文用千分位
// formatter 建一次（Intl.NumberFormat 建構成本不低，fmt 每次捲動會呼叫好幾次）
const formatters = computed(() => {
  const opts = { useGrouping: locale.value === "en" };
  const tag = locale.value === "en" ? "en-US" : "zh-TW";
  return {
    plain: new Intl.NumberFormat(tag, opts),
    signed: new Intl.NumberFormat(tag, { ...opts, signDisplay: "always" }),
  };
});
const fmt = (n: number, sign = false) =>
  (sign ? formatters.value.signed : formatters.value.plain).format(n);

const track = ref<HTMLElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const progress = ref(0);
// GA section_view：舞台被 pin，進度過 10% 才算看到圖表（見 useGaViewAt）
useGaViewAt(progress, "no_trapped_firechart", 0.1);
const scale = ref(1);
const reduced = ref(false);
// SSR 先用 pc，掛載後依視窗寬切換（斷點同 03 圖表）
const layoutId = ref<LayoutId>("pc");
const L = computed(() => LAYOUTS[layoutId.value]);
const pos = computed(() =>
  reduced.value ? snapReduced(progress.value) : progress.value,
);
const state = computed(() => stateAt(pos.value));

// ── 點只建一次 ──
let dots: FireDots | null = null;
// 先讀 state 再判斷 dots（dots 不是 reactive，SSR 時是 null，要讓 computed 追蹤到捲動）
const counts = computed(() => {
  const shrink = state.value.shrink;
  return dots ? countsAt(dots, shrink) : PERIODS[0];
});

// ── 設計稿 1、2 的文字 ──
const shrinkT = computed(() => state.value.shrink);
const periodSwap = computed(() => clamp01((shrinkT.value - 0.4) / 0.2));
const diffOpacity = computed(() => clamp01((shrinkT.value - 0.8) / 0.2));
const labels = computed(() => {
  const t = shrinkT.value;
  const [before, after] = PERIODS;
  return [
    {
      id: "fires",
      label: props.copy.fires.label,
      count: props.copy.fires.count.replace("{n}", fmt(counts.value.fires)),
      diff: props.copy.diff.replace(
        "{d}",
        fmt(after.fires - before.fires, true),
      ),
      x: lerp(L.value.compare[0].fireLabelX, L.value.compare[1].fireLabelX, t),
    },
    {
      id: "deaths",
      label: props.copy.deaths.label,
      count: props.copy.deaths.count.replace("{n}", fmt(counts.value.deaths)),
      diff: props.copy.diff.replace(
        "{d}",
        fmt(after.deaths - before.deaths, true),
      ),
      x: lerp(
        L.value.compare[0].deathLabelX,
        L.value.compare[1].deathLabelX,
        t,
      ),
    },
  ];
});

// ── 設計稿 5 的座標軸 ──
const ticks = Array.from({ length: 8 }, (_, k) => ({
  y: CHART.base - deathH(k),
  fires: k * 1000,
  deaths: k,
}));
const years = YEARS.map((y, i) => ({
  y,
  x: CHART.yearX0 + i * CHART.yearPitch,
}));
// mob：長條長到內文欄右緣後，圖例、座標軸、年份跟長條一起往左平移；標題、註解不動、寬度限內文欄
const pan = computed(() => chartPan(L.value, state.value.grow));
const textW = computed(() =>
  Math.min(CHART.w, L.value.frame.w - L.value.chart.x * 2),
);

// ── 量尺寸：舞台依視窗高度縮放，Canvas 依實際像素出圖 ──
let dpr = 1;
// 由 watchViewport 呼叫（debounce；觸控裝置上網址列伸縮這種只有高度變的 resize 不算）
function measure() {
  const w = window.innerWidth;
  layoutId.value =
    w >= PC_BREAKPOINTS ? "pc" : w >= TABLET_BREAKPOINTS ? "pad" : "mob";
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
    drawnKey = "";
    field = null;
    fieldKey = "";
  }
  schedule();
}

let raf = 0;
/** 上次畫的版面與 canvas 用到的狀態；舞台淡入、停留時 pos 在變但點陣不變，不必重畫 */
let drawnKey = "";
/**
 * 點陣快取：整片火災點先畫進離屏 canvas，每格只 clip 幾個矩形貼上（pad、mob 逐顆畫 3.5 萬個點會卡頓）。
 * 依 layout 與 px（舞台縮放 × dpr）建立，任一個變了就重建；點陣收完（collapse = 1）之後用不到，也就不建。
 */
let field: FireField | null = null;
/** 上次嘗試建快取的 layout|px；建不起來（拿不到 2d context）時不每格重試，直接逐顆畫 */
let fieldKey = "";
function draw() {
  raf = 0;
  const ctx = canvas.value?.getContext("2d");
  if (!ctx || !dots) return;
  const s = state.value;
  const key = `${layoutId.value}|${s.shrink}|${s.collapse}|${s.enlarge}|${s.align}|${s.grow}`;
  if (key === drawnKey) return;
  drawnKey = key;
  const k = scale.value * dpr;
  const px = 1 / k;
  const wantKey = `${layoutId.value}|${px}`;
  if (s.collapse < 1 && fieldKey !== wantKey) {
    fieldKey = wantKey;
    field = createFireField(L.value, dots, px, () =>
      document.createElement("canvas"),
    );
  }
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.clearRect(0, 0, L.value.frame.w, L.value.frame.h);
  drawFireChart(ctx, L.value, dots, state.value, px, field);
}
function schedule() {
  if (!raf) raf = requestAnimationFrame(draw);
}
watch(pos, schedule);

let st: ScrollTrigger | null = null;
let stopWatch: (() => void) | null = null;
onMounted(() => {
  reduced.value = matchMedia("(prefers-reduced-motion: reduce)").matches;
  dots = buildFireDots();
  gsap.registerPlugin(ScrollTrigger);
  st = ScrollTrigger.create({
    trigger: track.value,
    start: "top top",
    end: "bottom bottom",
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
  <div
    class="no-trapped-fire-chart"
    :class="`no-trapped-fire-chart--${layoutId}`"
  >
    <div
      ref="track"
      class="no-trapped-fire-chart__track"
      :style="{ '--track': TRACK_VH }"
    >
      <!-- 頭尾原地淡入、淡出；減少動態時不淡 -->
      <div
        class="no-trapped-fire-chart__stage"
        :style="{ opacity: reduced ? 1 : state.stageOpacity }"
      >
        <div
          class="no-trapped-fire-chart__frame"
          :style="{
            width: `${L.frame.w}px`,
            height: `${L.frame.h}px`,
            '--scale': scale,
          }"
        >
          <canvas
            ref="canvas"
            class="no-trapped-fire-chart__canvas"
            aria-hidden="true"
          />

          <!-- 設計稿 1、2：數量對比 -->
          <div
            class="no-trapped-fire-chart__compare"
            :style="{ opacity: state.compareOpacity }"
            aria-hidden="true"
          >
            <p
              class="no-trapped-fire-chart__title"
              :style="{
                left: `${L.title.x}px`,
                width: `${L.title.w}px`,
                bottom: `${L.frame.h - L.title.bottom}px`,
              }"
            >
              {{ copy.title }}
            </p>
            <p
              class="no-trapped-fire-chart__period"
              :style="{ top: `${L.periodTop}px` }"
            >
              <span :style="{ opacity: 1 - periodSwap }">{{
                copy.periods[0]
              }}</span>
              <span :style="{ opacity: periodSwap }">{{
                copy.periods[1]
              }}</span>
            </p>
            <p
              v-for="l in labels"
              :key="l.id"
              class="no-trapped-fire-chart__label"
              :style="{ top: `${L.labelsTop}px`, left: `${l.x}px` }"
            >
              {{ l.label }}<br />{{ l.count
              }}<span
                class="no-trapped-fire-chart__diff"
                :style="{ opacity: diffOpacity, '--diff': diffOpacity }"
                >{{ l.diff }}</span
              >
            </p>
          </div>

          <!-- 設計稿 4、5：20 年圖表的框（長條、折線在 Canvas） -->
          <div
            class="no-trapped-fire-chart__chart"
            :style="{
              left: `${L.chart.x}px`,
              top: `${L.chart.y}px`,
              width: `${CHART.w}px`,
              opacity: state.chartOpacity,
            }"
            aria-hidden="true"
          >
            <p
              class="no-trapped-fire-chart__chart-title"
              :style="{ width: `${textW}px` }"
            >
              {{ copy.chartTitle }}
            </p>
            <div
              class="no-trapped-fire-chart__plot"
              :style="{ transform: pan ? `translateX(${-pan}px)` : undefined }"
            >
              <p
                class="no-trapped-fire-chart__legend"
                :style="{ top: `${CHART.legendTop}px` }"
              >
                <span
                  class="no-trapped-fire-chart__legend-item no-trapped-fire-chart__legend-item--line"
                >
                  {{ copy.legend.fires }}
                </span>
                <span
                  class="no-trapped-fire-chart__legend-item no-trapped-fire-chart__legend-item--bar"
                >
                  {{ copy.legend.deaths }}
                </span>
              </p>
              <template v-for="t in ticks" :key="t.deaths">
                <span
                  class="no-trapped-fire-chart__tick no-trapped-fire-chart__tick--left"
                  :style="{ top: `${t.y}px` }"
                >
                  {{ t.fires }}
                </span>
                <span
                  class="no-trapped-fire-chart__tick no-trapped-fire-chart__tick--right"
                  :style="{ top: `${t.y}px` }"
                >
                  {{ t.deaths }}
                </span>
              </template>
              <span
                v-for="y in years"
                :key="y.y"
                class="no-trapped-fire-chart__year"
                :style="{ left: `${y.x}px`, top: `${CHART.yearTop}px` }"
              >
                {{ y.y }}
              </span>
            </div>
            <p
              class="no-trapped-fire-chart__note"
              :style="{ top: `${CHART.noteTop}px`, width: `${textW}px` }"
            >
              {{ note }}<br />{{ source }}
            </p>
          </div>

          <!-- 給螢幕閱讀器 -->
          <div class="no-trapped-fire-chart__sr">
            <p>{{ alt }}</p>
            <p>
              {{ copy.periods[0] }}: {{ copy.fires.label }}
              {{ fmt(PERIODS[0].fires) }}, {{ copy.deaths.label }}
              {{ fmt(PERIODS[0].deaths) }}
            </p>
            <p>
              {{ copy.periods[1] }}: {{ copy.fires.label }}
              {{ fmt(PERIODS[1].fires) }}, {{ copy.deaths.label }}
              {{ fmt(PERIODS[1].deaths) }}
            </p>
            <p>{{ copy.chartTitle }}</p>
            <ul>
              <li v-for="(y, i) in YEARS" :key="y">
                {{ y }}: {{ copy.legend.fires }} {{ FIRES[i] ?? "—" }},
                {{ copy.legend.deaths }} {{ DEATHS[i] }}
              </li>
            </ul>
            <p>{{ note }} {{ source }}</p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
