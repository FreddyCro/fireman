<!--
  04 各國消防員服務比（設計稿 pc 2423:5630＋旁邊狀態 2423:6578、2423:7940、2423:10049；pad 2423:26623；mob 2426:35）。
  跑道四段、舞台 sticky 100svh。圓點用 Canvas 逐顆畫，跟著捲動在四個 stage 之間連續移動（版面計算在 utils/04.manpower/chartDots.ts）：
    0 一位民眾 → 1 日本 724（分兩段：大白點先移到左下第一格、邊移邊縮成一般格點，到位後其餘點才一顆顆、一排排
      由左到右出現，數字跟著從 1 跳到 724；分界 SCROLL_TIMING.manpower.chartIntroSplit）
    → 2 日本 vs 台灣（分兩段：日本方塊與台灣白底先滑到位、「台灣」同時淡入顯示 724，到位後橘點才接著白底一顆顆、
      一排排由左到右出現，數字跟著跳到 1280，排完才淡入「增加 77%」；分界 chartCompareSplit、chartFillEnd）
    → 3 五國長條（重排成長條，台灣整條轉橘，其他三國從底部長出）
  轉場一律直接位移：所有點同時出發、沿直線移動，不錯開（設計師回饋：不要扭動的感覺）。
  例外是上面兩次拆段（1223 設計回饋）：前段 easeInOut 停穩，後段 easeOut 一開始就在動，中間不空等；
  後段的點不移動、依序淡入（1223 第 60 列：不是整塊縮放、不是像俄羅斯方塊一樣組合上去）。
  文字（標題、國名、數字）留在 HTML、跟著同一套座標移動；畫面是裝飾，另附一份給螢幕閱讀器的文字版。
  圖下方接註解與資料來源（不 pin）。
-->
<script setup lang="ts">
import { useStepTrack } from '~/composables/04.manpower/useStepTrack';
import {
  buildLayout,
  chartCounts,
  comparePhase,
  diffOpacity,
  drawDots,
  easeOut,
  introPhase,
  lerpStage,
  STAGES,
  stagePos,
} from '~/utils/04.manpower/chartDots';
import type { ChartLayout } from '~/utils/04.manpower/chartDots';
import { COMPARE, COUNTRIES, SOURCES } from '~/utils/04.manpower/staffing';
import type { CountryId, SourceId } from '~/utils/04.manpower/staffing';
import { PC_BREAKPOINTS, TABLET_BREAKPOINTS } from '~/utils/constants';
import { SCROLL_TIMING } from '~/utils/scroll-timing';
import { createCountFormat, formatDiff, type DiffCopy } from '~/utils/chart-format';
import { gaClickButton } from '~/utils/tracking-event';
import './ManpowerChart.scss';

const props = defineProps<{
  data: {
    intro: { label: string; question: string; person: string };
    title: string;
    countries: Record<CountryId, string>;
    /** 人數樣板 "{count}人"：{count} 後面的字是單位，大數字旁用小字顯示；英文稿沒有單位，寫 "{count}" */
    count: string;
    /** 增減樣板 {up:"增加{d}%", down:"減少{d}%"}，{d} 為百分比絕對值 */
    diff: DiffCopy;
    /** 單位註記，每項一行；英文稿沒有，給 [] */
    unitNote: string[];
    note: string;
    sources: { label: string; sep: string; end: string; items: Record<SourceId, string> };
  };
}>();

const track = ref<HTMLElement | null>(null);
const stage = ref<HTMLElement | null>(null);
const box = ref<HTMLElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const introDot = ref<HTMLElement | null>(null);
const introHead = ref<HTMLElement | null>(null);
const titleEl = ref<HTMLElement | null>(null);
const { progress } = useStepTrack(track, STAGES);
// 解除鎖定後註解往上接：圖框底 → 註解 40px（設計稿 pc 2423:5630 圖 720、註解在 760；1210 設計回饋，見 usePinTail）
const NOTE_GAP = 40; // 同 $mp-gap-m
const { tail } = usePinTail(stage, box);
const noteStyle = computed(() => ({ marginTop: `${NOTE_GAP - tail.value}px` }));

// 系統設定減少動態：不做轉場，直接停在各 stage
const reduced = ref(false);
const pos = computed(() => {
  const p = stagePos(progress.value);
  return reduced.value ? Math.round(p) : p;
});

// ── 版面：量容器與 stage 0 大白點佔位，算出每顆點的位置 ──
const layout = shallowRef<ChartLayout | null>(null);
const wide = ref(false);
const isPc = ref(false);
const boxW = ref(0);
let dpr = 1;

function measure() {
  if (!box.value || !canvas.value || !introDot.value || !titleEl.value) return;
  const b = box.value.getBoundingClientRect();
  const d = introDot.value.getBoundingClientRect();
  wide.value = window.innerWidth >= TABLET_BREAKPOINTS;
  isPc.value = window.innerWidth >= PC_BREAKPOINTS;
  boxW.value = b.width;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.value.width = Math.round(b.width * dpr);
  canvas.value.height = Math.round(b.height * dpr);
  layout.value = buildLayout({
    w: b.width,
    h: b.height,
    wide: wide.value,
    titleBottom: titleEl.value.getBoundingClientRect().bottom - b.top,
    introX: d.left - b.left + d.width / 2,
    introY: d.top - b.top + d.height / 2,
    // 點距取裝置像素的整數倍，點才會等距（#131）
    dpr,
  });
}

// ── 畫：pos 或版面變了就排一個 rAF ──
let raf = 0;
function draw() {
  raf = 0;
  const ctx = canvas.value?.getContext('2d');
  if (!ctx || !layout.value) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, canvas.value!.width, canvas.value!.height);
  drawDots(ctx, layout.value, pos.value);
}
watch([pos, layout], () => {
  if (!raf) raf = requestAnimationFrame(draw);
});

let resizeObs: ResizeObserver | null = null;
onMounted(() => {
  reduced.value = matchMedia('(prefers-reduced-motion: reduce)').matches;
  measure();
  resizeObs = new ResizeObserver(() => measure());
  resizeObs.observe(box.value!);
  // 問句行數變了（字型載入完）會推動大白點，要重量
  resizeObs.observe(introHead.value!);
});
onBeforeUnmount(() => {
  resizeObs?.disconnect();
  cancelAnimationFrame(raf);
});

// ── 文字：透明度與位置跟著 pos ──
const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1);
// stage 0 → 1 兩段（introPhase）：問句在大白點移動時淡出（travel），大白點到位、小點開始長出來時
// 標題與「日本」才淡入（跟小點同一條 easeOut，曲線走到一半就全亮）。兩段不重疊，不會疊字
const intro = computed(() => introPhase(pos.value));
const introOpacity = computed(() => 1 - intro.value.travel);
const titleOpacity = computed(() => clamp01(easeOut(intro.value.grow) * 2));
// stage 1 → 2 兩段（comparePhase）：「台灣」在白底滑動時淡入（先顯示 724），橘點落下時數字才跳
const twOpacity = computed(() => comparePhase(pos.value).slide);
// 大數字跟著點跳（chartCounts）：日本 1 → 724 跟小點、台灣 724 → 1280 跟橘點，同一條 easeOut
const counts = computed(() => chartCounts(pos.value));

const from = COUNTRIES.find((c) => c.id === COMPARE.from)!;
const to = COUNTRIES.find((c) => c.id === COMPARE.to)!;
const diffPct = Math.round((to.perFirefighter / from.perFirefighter - 1) * 100);

/** 各國標籤從哪個 stage 開始出現（日本 1、台灣 2、其他 3） */
const appearAt = (id: CountryId) => (id === from.id ? 1 : id === to.id ? 2 : 3);

// 字級：stage 1、2 是大字（國名＋大數字），stage 3 縮成長條上方的小字（[大, 小]，依 1203 稿 2v2～4v2；
// mob 長條字 1223 第 60 列改：中文國名 18、英文 14，數字 24）
// 字距跟著縮：國名 0.1em（英文 pad 以上 5%、mob 0）→ 0、數字 0.05em → 0
const { locale } = useI18n();
// 數字中英文都千分位（#131：1,280）
const formatter = computed(() => createCountFormat(locale.value));
const fmt = (n: number) => formatter.value(n);
const FONT = {
  pc: { name: [30, 20], value: [72, 32], unit: 30 },
  pad: { name: [32, 20], value: [72, 32], unit: 32 },
  mob: { name: [25, 18], value: [42, 24], unit: 25 },
};
// 英文 pad 國名同 pc 30、mob 長條國名 14
const FONT_EN: Partial<Record<keyof typeof FONT, Partial<(typeof FONT)['pc']>>> = {
  pad: { name: [30, 20] },
  mob: { name: [25, 14] },
};
const MOB_BOX_W = 362;
// 國名字距：中文 10%；英文 pad 以上 5%（1223 第 60 列「Japan、Taiwan 調整字距 5%」）、mob 稿 0
const nameLs = (en: boolean, device: keyof typeof FONT) => (!en ? 0.1 : device === 'mob' ? 0 : 0.05);
const VALUE_LS = 0.05;
// 長條標籤的字級上限（× 每條寬度）：414 寬以上照稿，更窄的手機才縮，避免「1280」「Singapore」撞到隔壁或超出圖框
// （英文「Singapore」寬約 4.8em、「1,280」約 2.6em，係數 × 寬度要 ≤ 1；1224 iPhone SE 回饋：原本 0.24、0.44 會相黏）
const BAR_CAP = { name: { zh: 0.4, en: 0.207 }, value: 0.37 };

const labels = computed(() => {
  const L = layout.value;
  if (!L) return [];
  const device = isPc.value ? 'pc' : wide.value ? 'pad' : 'mob';
  const en = locale.value === 'en';
  const f = { ...FONT[device], ...(en ? FONT_EN[device] : {}) };
  // mob 大字依圖框寬等比縮（稿 362 寬）：數字對國名置中後「人」往右多伸半個字，320 寬的手機會超出畫面
  if (device === 'mob') {
    const k = Math.min(1, boxW.value / MOB_BOX_W);
    f.name = [f.name[0]! * k, f.name[1]!];
    f.value = [f.value[0]! * k, f.value[1]!];
    f.unit *= k;
  }
  const barName = Math.min(f.name[1]!, L.slotW * BAR_CAP.name[en ? 'en' : 'zh']);
  const barValue = Math.min(f.value[1]!, L.slotW * BAR_CAP.value);
  const ls = nameLs(en, device);
  const t3 = clamp01(pos.value - 2); // 往長條縮的進度
  return COUNTRIES.map((c) => {
    const start = appearAt(c.id);
    // 日本跟標題一起淡入、台灣在白底滑動時淡入；其他國家在 stage 2 → 3 轉場的後半淡入
    const opacity =
      start === 1 ? titleOpacity.value : start === 2 ? twOpacity.value : clamp01((pos.value - (start - 1)) * 2 - 1);
    // 數字跳動：日本、台灣跟著點（chartCounts），其他國家直接顯示
    let value = c.perFirefighter;
    if (c.id === from.id) value = counts.value.jp;
    if (c.id === to.id) value = counts.value.tw;
    return {
      id: c.id,
      name: props.data.countries[c.id],
      value,
      accent: !!c.highlight,
      style: {
        left: `${lerpStage(L.labelX[c.id], pos.value)}px`,
        top: `${L.labelTop}px`,
        opacity,
        visibility: opacity > 0 ? ('visible' as const) : ('hidden' as const),
      },
      nameStyle: { fontSize: `${f.name[0]! + (barName - f.name[0]!) * t3}px`, letterSpacing: `${ls * (1 - t3)}em` },
      valueStyle: { fontSize: `${f.value[0]! + (barValue - f.value[0]!) * t3}px`, letterSpacing: `${VALUE_LS * (1 - t3)}em` },
      // 單位只在大數字旁出現：進長條時連字級一起縮到 0，不佔長條標籤的寬度（長條改由「單位：人」註記）
      unitStyle: { fontSize: `${f.unit * (1 - t3)}px`, opacity: 1 - t3 },
    };
  });
});

// 增加 77%：台灣橘點全部出現後才淡入，進到長條前淡出（diffOpacity）
const diffStyle = computed(() => {
  const L = layout.value;
  if (!L) return { opacity: 0 };
  return { left: `${L.labelX[to.id][2]}px`, top: `${L.diffY}px`, opacity: diffOpacity(pos.value) };
});
/**
 * 小標、問句裡的 \n 是稿上指定的折行（1223 第 60 列）：換成 <br class="mp-chart__br">，哪個斷點折由 CSS 依語系決定
 * （中文問句只在 mob 折；英文小標、問句只在 pad 以上折）。英文折行處補空白，不折時字才不會黏在一起
 */
const lines = (s: string) => s.split('\n');
const lineSep = computed(() => (locale.value === 'en' ? ' ' : ''));
/** 螢幕閱讀器版：去掉折行 */
const flat = (s: string) => s.split('\n').join(lineSep.value);
/** 大數字旁的小字單位：樣板 {count} 後面的字（中文「人」，英文沒有） */
const unit = computed(() => props.data.count.split('{count}')[1] ?? '');
/**
 * 「單位：人」：pad 以上照稿（pc 2423:15227、pad 2423:35344）貼在長條正下方——
 * 文字左緣比日本長條左緣再往左 6px，文字中線在長條底下 28px（行高 24 → 頂端 +16）。mob 稿靠內容欄左緣，交給 CSS
 */
const UNIT_NOTE = { dx: -6, dy: 28 - 24 / 2 };
const unitNoteStyle = computed(() => {
  const opacity = clamp01((pos.value - 2.5) * 2);
  const L = layout.value;
  if (!wide.value || !L) return { opacity };
  return { opacity, left: `${L.barLeft + UNIT_NOTE.dx}px`, top: `${L.baseline + UNIT_NOTE.dy}px` };
});

const sources = computed(() => SOURCES.map((s) => ({ ...s, name: props.data.sources.items[s.id] })));
</script>

<template>
  <div class="mp-chart">
    <div ref="track" class="mp-chart__track" :style="{ '--steps': STAGES, '--step-vh': SCROLL_TIMING.manpower.chartStepVh }">
      <div ref="stage" class="mp-chart__stage">
        <div ref="box" class="mp-chart__box">
          <canvas ref="canvas" class="mp-chart__canvas" aria-hidden="true" />

          <!-- 畫面（裝飾） -->
          <div class="mp-chart__visual" aria-hidden="true">
            <div class="mp-chart__intro" :style="{ opacity: introOpacity }">
              <!-- 小標＋問句：mob 上移到跟後面標題同高（1223 第 60 列「上移同高」），pad 以上照舊跟一位民眾一起置中 -->
              <div ref="introHead" class="mp-chart__intro-head">
                <p class="mp-chart__intro-label">
                  <template v-for="(line, i) in lines(data.intro.label)" :key="i"
                    ><template v-if="i > 0">{{ lineSep }}<br class="mp-chart__br" /></template>{{ line }}</template
                  >
                </p>
                <p class="mp-chart__intro-question">
                  <template v-for="(line, i) in lines(data.intro.question)" :key="i"
                    ><template v-if="i > 0">{{ lineSep }}<br class="mp-chart__br" /></template>{{ line }}</template
                  >
                </p>
              </div>
              <p class="mp-chart__person">
                {{ data.intro.person }}
                <!-- 大白點由 Canvas 畫，這裡只佔位、給 Canvas 量位置 -->
                <span ref="introDot" class="mp-chart__person-dot" />
              </p>
            </div>

            <p ref="titleEl" class="mp-chart__title" :style="{ opacity: titleOpacity }">{{ data.title }}</p>

            <div
              v-for="l in labels"
              :key="l.id"
              class="mp-chart__label"
              :class="{ 'mp-chart__label--accent': l.accent }"
              :style="l.style"
            >
              <span class="mp-chart__name" :style="l.nameStyle">{{ l.name }}</span>
              <!-- 數字對國名置中（設計師 1208 回饋）：左邊放一個隱形的等寬單位抵銷右邊的「人」 -->
              <span class="mp-chart__value" :style="l.valueStyle"
                ><span v-if="unit" class="mp-chart__unit mp-chart__unit--ghost" :style="l.unitStyle">{{ unit }}</span
                >{{ fmt(l.value) }}<span v-if="unit" class="mp-chart__unit" :style="l.unitStyle">{{ unit }}</span></span
              >
            </div>

            <p class="mp-chart__diff" :style="diffStyle">{{ formatDiff(diffPct, data.diff, fmt) }}</p>
            <p v-if="data.unitNote.length" class="mp-chart__unit-note" :style="unitNoteStyle">
              <template v-for="(line, i) in data.unitNote" :key="i"><br v-if="i > 0" />{{ line }}</template>
            </p>
          </div>

          <!-- 給螢幕閱讀器的文字版 -->
          <div class="mp-chart__sr">
            <p>{{ flat(data.intro.label) }}{{ flat(data.intro.question) }}</p>
            <p>{{ data.title }}</p>
            <ul>
              <li v-for="c in COUNTRIES" :key="c.id">{{ data.countries[c.id] }} {{ data.count.replace('{count}', fmt(c.perFirefighter)) }}</li>
            </ul>
          </div>
        </div>
      </div>
    </div>

    <div class="mp-chart__note" :style="noteStyle">
      <p>{{ data.note }}</p>
      <p>
        {{ data.sources.label }}<template v-for="(s, i) in sources" :key="s.id"
          ><template v-if="i > 0">{{ data.sources.sep }}</template
          ><a
            v-if="s.href"
            :href="s.href"
            target="_blank"
            rel="noopener noreferrer"
            @click="gaClickButton('source', s.id)"
            >{{ s.name }}</a
          ><template v-else>{{ s.name }}</template></template
        >{{ data.sources.end }}
      </p>
    </div>
  </div>
</template>
