<!-- 「消防員之死」捲動動畫，原為 fire-story POC 的 C 版（paced）。分鏡與時間軸在 utils/01.hero/scene.ts。 -->
<script setup lang="ts">
import { bootViewport } from '~/utils/boot-viewport';
import { deviceOfWidth, type Device } from '~/utils/get-device';
import { webpOf } from '~/utils/webp';
import { clamp01 } from '~/utils/paper-scroll/keyframes';
import {
  HERO_C4_3_PUSH,
  HERO_FIRST_IMAGE,
  HERO_SEQUENCE,
  HERO_TITLE_SCRUB,
  HERO_TRACK_VH,
  c4Mid,
  heroMobCrop,
  heroScene,
  type HeroLocale,
  presence,
  type HeroCue,
  type HeroScrollCue,
  scrollT,
} from '~/utils/01.hero/scene';
import './Hero.scss';

const str = useCopy().hero;

// 設計師回饋（FEEDBACK_1 hero-1）：第一張窗戶圖 preload，免得一進站畫面全黑。場景也把它標成 priority，載到就開始畫
const assetUrl = useAssetUrl();
useHead({
  // 只 preload webp（type 讓不支援的瀏覽器跳過）；不支援的走 fallback，由場景自己載
  link: [{ rel: 'preload', as: 'image', href: assetUrl(webpOf(HERO_FIRST_IMAGE)), fetchpriority: 'high', type: 'image/webp' }],
});

// C4 影片三載具各一組。hero 在首屏，不能 prerender 先掛 pc 再換（會白載 pc 素材）：
// client 在 setup 就依寬度決定；場景只影響 canvas，不影響 DOM，hydration 不會不一致。之後跨斷點才重掛
// 標題影片依語系選檔（沒有動態切換語系，換語系＝換頁）
// 橫式幻燈片在直式的 mob 舞台載裁切版（heroMobCrop）；手機轉向跨過 3:4 時跟跨斷點一樣重掛
// 開場用 stable-vh plugin 剛量好的值（utils/boot-viewport.ts），不再讀一次 clientWidth 逼出整頁強制 layout
const viewportState = (boot = false) => {
  const { width: w, height: h } = (boot && bootViewport()) || {
    width: document.documentElement.clientWidth,
    height: document.documentElement.clientHeight,
  };
  const d = deviceOfWidth(w);
  return { device: d, mobCrop: heroMobCrop(d, w, h) };
};
const initial = import.meta.client ? viewportState(true) : { device: 'pc' as Device, mobCrop: false };
const device = ref<Device>(initial.device);
const mobCrop = ref(initial.mobCrop);
const { locale } = useI18n();
const heroLocale: HeroLocale = locale.value === 'en' ? 'en' : 'zh';
const scene = computed(() => heroScene(device.value, heroLocale, mobCrop.value));
const onResize = () => {
  const s = viewportState();
  device.value = s.device;
  mobCrop.value = s.mobCrop;
};
onMounted(() => window.addEventListener('resize', onResize));
onBeforeUnmount(() => window.removeEventListener('resize', onResize));

// 除錯面板在手機上會蓋住半個畫面，網址加 ?debug 才開；prerender 時不知道 query，掛載後才判斷以免 hydration 不一致
const debug = ref(false);
// ?debug 時的 trigger line：4-3 綁捲動推進（HERO_C4_3_PUSH），熄滅後標題依時間淡入，粉末化動態綁捲動 HERO_TITLE_SCRUB
const debugMarkers = [
  { p: HERO_SEQUENCE.steps[1]!.trigger, label: '4-3 觸發' },
  { p: HERO_C4_3_PUSH[1], label: '4-3 熄滅（push 終點，標題淡入）' },
  { p: HERO_TITLE_SCRUB[0], label: '標題動態開始' },
  { p: HERO_TITLE_SCRUB[1], label: '標題動態結束' },
];
onMounted(() => {
  debug.value = new URLSearchParams(location.search).has('debug');
});

// 設計師回饋（FEEDBACK_1 hero-2）：文字動態只有兩種

/** a. 向上滾動：從畫面底下進來、往上滑走，不淡入淡出；--t 給 CSS（.sec-hero__scroll）算位移 */
const scrollStyle = (cue: HeroScrollCue, p: number, on = true) => {
  const t = scrollT(cue, p);
  return { '--t': t, visibility: on && t > 0 && t < 1 ? 'visible' : 'hidden' } as const;
};

/**
 * 標題影片畫不出來（PaperScene.missingVideos 有 title：沒有第一格，例：iOS 低耗電模式擋自動播放）時改顯示文字標題；
 * 粉末化區間（HERO_TITLE_SCRUB）跟著捲動淡出。影片一到就拿掉，改回場景裡的影片
 */
const titleFallback = (missing: string, p: number) => {
  if (!missing.split(',').includes('title')) return null;
  const [a, b] = HERO_TITLE_SCRUB;
  return { opacity: 1 - clamp01((p - a) / (b - a)) };
};

/** b. 原地淡入淡出 */
const fadeStyle = (cue: HeroCue, p: number) => {
  const v = presence(cue, p);
  return { opacity: v, visibility: v > 0 ? 'visible' : 'hidden' } as const;
};


</script>

<template>
  <section id="hero" class="sec-hero">
    <!-- GA：捲到標題影片開始粉末化（HERO_TITLE_SCRUB 起點）才算看到標題；標題本身在 4-3 播完時就依時間淡入，可能更早出現 -->
    <PaperStage
      :key="`${device}-${mobCrop}`"
      :scene="scene"
      :track-vh="HERO_TRACK_VH"
      :debug="debug"
      :ga-view="{ term: 'hero_title', at: HERO_TITLE_SCRUB[0] }"
      :markers="debugMarkers"
      report-loading
    >
      <template #default="{ progress, sequence, missing }">
        <div class="sec-hero__scroll sec-hero__incident" :style="scrollStyle('incident', progress)">
          <!-- 1223 #119：日期併進第一句（「2026年1月21日，…」），不再單獨一行 -->
          <p class="sec-hero__incident-body">{{ str.incident.body }}</p>
        </div>
        <p class="sec-hero__scroll sec-hero__caption" :style="scrollStyle('mask', progress)">{{ str.mask }}</p>
        <p class="sec-hero__line sec-hero__line--last" :style="fadeStyle('lastWords', progress)">
          <span v-for="l in str.lastWords" :key="l">{{ l }}</span>
        </p>
        <!-- 4-1 播完（4-2 出現）才可見：說明文字、27 名、名單一起片尾字幕式往上 -->
        <div class="sec-hero__scroll sec-hero__roll" :style="scrollStyle('roll', progress, c4Mid(sequence))">
          <p class="sec-hero__caption sec-hero__caption--victim">{{ str.victim }}</p>
          <p class="sec-hero__roll-head">
            <span v-for="l in str.count" :key="l">{{ l }}</span>
          </p>
          <ul class="sec-hero__roll-list">
            <li v-for="p in str.roll.names" :key="p.name" class="sec-hero__roll-item">
              <span class="sec-hero__roll-name">{{ p.name }}</span>
              <span class="sec-hero__roll-date">{{ p.date }}</span>
            </li>
          </ul>
        </div>
        <!-- 畫面上的標題是場景裡的影片（scene.ts title），這裡只留給螢幕閱讀器與 SEO；影片畫不出來時才顯示（titleFallback） -->
        <h1
          class="sec-hero__title"
          :class="{ 'sec-hero__title--fallback': titleFallback(missing, progress) }"
          :style="titleFallback(missing, progress) ?? undefined"
        >
          {{ str.pageTitle }}
        </h1>
      </template>
    </PaperStage>
  </section>
</template>
