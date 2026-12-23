<!--
  案例區：跨過視窗中線的素材放大（active），情境圖依中線位置換圖。
  都在 scroll handler 裡即時量位置：active 會改變高度、推動下方素材，事先算好的 ScrollTrigger 會失準。
  同理整塊高度變了，後面段落的 ScrollTrigger 也要重算（見 onRootResize）。
-->
<script setup lang="ts">
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  isMedia,
  placeFor,
  stageCount,
  stepAt,
  type CaseItem,
  type CaseLayout,
  type CaseOverlayArrow,
  type CaseOverlayText,
} from '~/utils/case-story';
import { PC_BREAKPOINTS, TABLET_BREAKPOINTS } from '~/utils/constants';
import { SCROLL_TIMING } from '~/utils/scroll-timing';
import './CaseStory.scss';

interface ItemCopy {
  text?: string;
  /** heading 分行（報告名＋日期），取代 text */
  lines?: string[];
  alt?: string;
  overlay?: string;
  /** photo：圖說，疊在照片底部（同翻譯框，active 時才淡入）；同時當 img 的 alt */
  caption?: string;
  /** doc：英文版報紙翻譯 */
  translation?: string;
  steps?: Record<string, { title?: string; label?: string }>;
}

interface CaseCopy {
  date: string;
  title: string[];
  /** **…** 包起來的字＝重點（粗體白字） */
  body: string;
  /** 殉職人數圖檔名主幹：pad／mob 補 _pad／_mob.svg，pc 補 _pc.png（1210 交件 2 倍圖） */
  countSvg: string;
  countAlt: string;
  items: Record<string, ItemCopy>;
}

const props = defineProps<{ layout: CaseLayout; copy: CaseCopy }>();

const assetUrl = useAssetUrl();
const STEP_KEYS = ['a', 'b', 'c', 'd', 'e'];
const MQ_MOB = `(max-width: ${TABLET_BREAKPOINTS - 0.02}px)`;
const MQ_PAD = `(max-width: ${PC_BREAKPOINTS - 0.02}px)`;

/** body 依 **…** 切段：偶數段一般文字、奇數段重點 */
const bodyParts = computed(() => props.copy.body.split(/\*\*(.+?)\*\*/));

const { locale } = useI18n();

const items = computed(() =>
  props.layout.items.map((it, index) => {
    const copy = props.copy.items[it.id] ?? ({} as ItemCopy);
    if (it.kind !== 'photo') return { ...it, index, copy };
    return {
      ...it,
      // 英文版另有照片（en.src、en.ratio）就換掉
      ...(locale.value === 'en' ? it.en : undefined),
      index,
      copy,
      overlayText: it.overlayText && placeFor(it.overlayText, locale.value),
      arrows: it.arrows?.map((a) => ({ src: a.src, ...placeFor(a, locale.value) })),
    };
  }),
);

/**
 * 疊字、箭頭的位置給 CSS 變數，mob／pad 以上在 SCSS 挑（行內樣式寫不了 media query）：
 * --at-* 是 pc（pad 同），--at-*-mob 是手機
 */
function placeStyle(p: { pc: Partial<CaseOverlayArrow & CaseOverlayText>; mob: Partial<CaseOverlayArrow & CaseOverlayText> }) {
  const style: Record<string, string> = {};
  for (const [suffix, v] of [
    ['', p.pc],
    ['-mob', p.mob],
  ] as const) {
    style[`--at-x${suffix}`] = `${v.x}%`;
    style[`--at-y${suffix}`] = `${v.y}%`;
    if (v.w) style[`--at-w${suffix}`] = `${v.w}%`;
    if (v.r) style[`--at-r${suffix}`] = `${v.r}deg`;
    if (v.wrap) style[`--at-wrap${suffix}`] = `${v.wrap}px`;
  }
  return style;
}

/**
 * 英文翻譯框位置。有投影的 PNG 貼齊紙面後再往投影多蓋 1px：縮放後框邊落在小數像素，紙面邊緣的反鋸齒會透出一條亮線；
 * 投影在黑底上，灰底 multiply 蓋上去看不出來。
 */
function translationStyle(t?: Extract<CaseItem, { kind: 'doc' }>['translation']) {
  if (t?.paper) return { '--tr-x': `calc(${t.paper.x}% - 1px)`, '--tr-bottom': `calc(${t.paper.bottom}% - 1px)` };
  if (t?.bottom) return { '--tr-bottom': `${t.bottom}%` };
  return undefined;
}

/** steps item 目前這一步的標題與溫度計文字 */
const stepCopy = (it: CaseItem & { copy: ItemCopy }, i: number) => it.copy.steps?.[STEP_KEYS[i]!] ?? {};

/** 溫度計漸層（@property 註冊過，換步驟時 transition） */
const thermoStyle = (stops: [number, number][], i: number) => ({
  '--thermo-white': stops[i]![0],
  '--thermo-orange': stops[i]![1],
});

const root = ref<HTMLElement | null>(null);
const introBox = ref<HTMLElement | null>(null);
const textEl = ref<HTMLElement | null>(null);
const countEl = ref<HTMLElement | null>(null);
const itemEls = ref<HTMLElement[]>([]);

const textShown = useReveal(textEl, { threshold: SCROLL_TIMING.reveal.caseText });
const countShown = useReveal(countEl, { threshold: SCROLL_TIMING.reveal.caseText });

/** 目前 active 的 item index（null＝還沒捲到第一個素材） */
const active = ref<number | null>(null);
/** steps item 的目前步驟（兩階段照片的目前階段也記這裡），key 是 item id */
const steps = reactive<Record<string, number>>({});
/** 左欄高度，PC sticky 垂直置中用 */
const introH = ref(0);
/** 右欄文件小字（含分隔線）高度，PC 左欄起始位置用 */
const leadH = ref(0);

let raf = 0;
let resizeObs: ResizeObserver | null = null;

const update = () => {
  raf = 0;
  const el = root.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const vh = innerHeight;
  // 不在畫面附近就不算
  if (rect.bottom < -vh || rect.top > vh * 2) return;

  // 觸發線（預設視窗中線）：素材跨過就 active；最後一張過線後，再捲 mid 的距離淡出完
  const mid = vh * SCROLL_TIMING.focusLine;
  const media = itemEls.value
    .map((node) => ({ node, i: Number(node.dataset.index), it: props.layout.items[Number(node.dataset.index)]! }))
    .filter(({ it }) => isMedia(it));

  let hit: number | null = null;
  for (const { node, i, it } of media) {
    const r = node.getBoundingClientRect();
    if (r.top <= mid && r.bottom >= mid) hit = i;
    // steps 換圖、兩階段照片換階段：中線走過 item 的進度平均切段
    const n = stageCount(it);
    if (n > 1) steps[it.id] = stepAt((mid - r.top) / r.height, n);
  }
  if (hit !== null) active.value = hit;
  else if (media[0] && media[0].node.getBoundingClientRect().top > mid) active.value = null;
  // 中線落在素材間距或已過最後一個：維持上一個 active（最後一張停在放大狀態一起往上收）

  // 退場：最後一張素材過了視窗中線才綁捲動淡出
  const last = media.at(-1)?.node.getBoundingClientRect();
  const fade = last ? (mid - last.bottom) / mid : 0;
  el.style.opacity = fade > 0 ? String(Math.max(0, 1 - fade)) : '';
};

const onScroll = () => {
  if (!raf) raf = requestAnimationFrame(update);
};

// 整塊的高度：active 放大（含 transition 中每一格）、hydrate 後量到 --intro-h／--lead-h，都會推動後面所有段落，
// 後面已經建好的 ScrollTrigger（03 工廠圖表、04、05…）start／end 就差了這麼多（PC 一個案例 98～168 px）。
// 高度一變就排 ScrollTrigger.refresh(true)：0.2 秒防抖（transition 跑完才算一次）、讀者正在捲動就等捲完；
// 頁面沒有 ScrollTrigger pin，refresh 只重算觸發點，不改版面，畫面不會被推。第一次回報是初始高度，不算變化。
let rootH: number | null = null;
function onRootResize(e: ResizeObserverEntry) {
  const h = Math.round(e.borderBoxSize[0]?.blockSize ?? e.contentRect.height);
  if (rootH !== null && h !== rootH) ScrollTrigger.refresh(true);
  rootH = h;
}

onMounted(() => {
  const lead = itemEls.value.find((n) => n.dataset.index === '0' && props.layout.items[0]?.kind === 'heading');
  resizeObs = new ResizeObserver((entries) => {
    for (const e of entries) {
      if (e.target === root.value) onRootResize(e);
      else if (e.target === introBox.value) introH.value = e.contentRect.height;
      else leadH.value = e.borderBoxSize[0]?.blockSize ?? 0;
    }
    onScroll();
  });
  if (root.value) resizeObs.observe(root.value);
  if (introBox.value) resizeObs.observe(introBox.value);
  if (lead) resizeObs.observe(lead);
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll, { passive: true });
  update();
});

onBeforeUnmount(() => {
  cancelAnimationFrame(raf);
  removeEventListener('scroll', onScroll);
  removeEventListener('resize', onScroll);
  resizeObs?.disconnect();
});
</script>

<template>
  <article
    ref="root"
    class="case-story"
    :class="`case-story--${layout.id}`"
    :style="{ '--intro-h': `${introH}px`, '--lead-h': `${leadH}px` }"
  >
    <div class="case-story__aside">
      <div class="case-story__intro">
        <div ref="introBox" class="case-story__intro-box">
          <div ref="textEl" class="case-story__text" :class="{ 'case-story__text--shown': textShown[0] }">
            <p class="case-story__date">{{ copy.date }}</p>
            <h3 class="case-story__heading">
              <span v-for="l in copy.title" :key="l">{{ l }}</span>
            </h3>
            <p class="case-story__body">
              <template v-for="(part, i) in bodyParts" :key="i">
                <strong v-if="i % 2" class="case-story__em">{{ part }}</strong>
                <template v-else>{{ part }}</template>
              </template>
            </p>
          </div>
          <picture ref="countEl" class="case-story__count" :class="{ 'case-story__count--shown': countShown[0] }">
            <!--
              三載具都是 2 倍 PNG（pc 1210、pad／mob 1217 交件取代 SVG；countSvg 沿用舊 key 名，值是不含裝置後綴的主幹），
              用 2x 描述讓顯示尺寸＝原稿
            -->
            <source :media="MQ_MOB" :srcset="`${assetUrl(`${copy.countSvg}_mob.png`)} 2x`" />
            <source :media="MQ_PAD" :srcset="`${assetUrl(`${copy.countSvg}_pad.png`)} 2x`" />
            <img
              class="case-story__count-img"
              :src="assetUrl(`${copy.countSvg}_pc.png`)"
              :srcset="`${assetUrl(`${copy.countSvg}_pc.png`)} 2x`"
              :alt="copy.countAlt"
            />
          </picture>
        </div>
      </div>
    </div>

    <div class="case-story__list">
      <div
        v-for="it in items"
        :key="it.id"
        ref="itemEls"
        class="case-story__item"
        :class="[`case-story__item--${it.kind}`, { 'case-story__item--active': active === it.index }]"
        :data-index="it.index"
      >
        <p v-if="it.kind === 'heading' && it.copy.lines" class="case-story__doc-title case-story__doc-title--lines">
          <span v-for="l in it.copy.lines" :key="l" class="case-story__doc-line">{{ l }}</span>
        </p>
        <p v-else-if="it.kind === 'heading'" class="case-story__doc-title">{{ it.copy.text }}</p>

        <p v-else-if="it.kind === 'quote'" class="case-story__quote">{{ it.copy.text }}</p>

        <div v-else-if="it.kind === 'doc'" class="case-story__frame" :style="{ aspectRatio: it.ratio }">
          <UImg class="case-story__img" :src="it.src" :alt="it.copy.alt ?? ''" loading="lazy" />
          <UImg
            class="case-story__img case-story__img--focus"
            :src="it.focus"
            alt=""
            aria-hidden="true"
            loading="lazy"
          />
          <!-- 英文版報紙翻譯：疊在剪報上（預設滿版貼底，位置見 layout 的 translation），active（放大、換焦點圖）時才淡入；中文版 translation 留空不出 -->
          <div
            v-if="it.copy.translation"
            class="case-story__translation"
            :style="translationStyle(it.translation)"
          >
            <p class="case-story__translation-text">{{ it.copy.translation }}</p>
          </div>
        </div>

        <!--
          兩階段照片（reveal）：第一階段原圖；捲過一半（--on）才壓暗、淡入疊字與箭頭。
          疊字用 v-text 原樣放入：--fixed 以 white-space: pre 保留文案的 \n，模板縮排的空白不能混進來
        -->
        <div
          v-else-if="it.kind === 'photo'"
          class="case-story__frame"
          :class="{
            'case-story__frame--reveal': it.reveal,
            'case-story__frame--on': it.reveal && (steps[it.id] ?? 0) > 0,
          }"
          :style="{ aspectRatio: it.ratio, '--dim': it.reveal?.dim }"
        >
          <UImg class="case-story__img" :src="it.src" :alt="it.copy.alt ?? it.copy.caption ?? ''" loading="lazy" />
          <span v-if="it.reveal?.dim" class="case-story__dim" aria-hidden="true" />
          <img
            v-for="a in it.arrows"
            :key="a.src"
            class="case-story__arrow"
            :src="assetUrl(a.src)"
            alt=""
            aria-hidden="true"
            :style="placeStyle(a)"
          />
          <p
            v-if="it.overlayText && it.copy.overlay"
            class="case-story__overlay"
            :class="{
              'case-story__overlay--fixed': it.overlayText.pc.fixed,
              'case-story__overlay--start': it.overlayText.pc.origin === 'start',
              'case-story__overlay--ink': it.overlayText.pc.ink,
            }"
            :style="placeStyle(it.overlayText)"
            v-text="it.copy.overlay"
          />
        </div>
        <!-- 圖說：放在照片下方（1211 設計師回饋：不壓在圖上），active（放大）時才展開、淡入；文字已當 img 的 alt，這裡不重複念 -->
        <div v-if="it.kind === 'photo' && it.copy.caption" class="case-story__caption" aria-hidden="true">
          <p class="case-story__caption-text">{{ it.copy.caption }}</p>
        </div>

        <figure v-else-if="it.kind === 'steps'" class="case-story__steps">
          <figcaption class="case-story__steps-title">{{ stepCopy(it, steps[it.id] ?? 0).title }}</figcaption>
          <div class="case-story__steps-row">
            <div class="case-story__steps-pic" :style="{ aspectRatio: it.ratio }">
              <UImg
                v-for="(src, si) in it.srcs"
                :key="src"
                class="case-story__img case-story__img--step"
                :class="{ 'case-story__img--step-on': si === (steps[it.id] ?? 0) }"
                :src="src"
                :alt="si === 0 ? (it.copy.alt ?? '') : ''"
                :aria-hidden="si === 0 ? undefined : 'true'"
                loading="lazy"
              />
            </div>
            <div v-if="it.thermometer" class="case-story__thermo">
              <span class="case-story__thermo-bar" :style="thermoStyle(it.thermometer, steps[it.id] ?? 0)" aria-hidden="true" />
              <span class="case-story__thermo-label">{{ stepCopy(it, steps[it.id] ?? 0).label }}</span>
            </div>
          </div>
        </figure>
      </div>
    </div>
  </article>
</template>
