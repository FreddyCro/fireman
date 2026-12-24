<!--
  02「超哥故事」捲動動畫：引言之後、美福倉儲之前。分鏡與時間軸在 utils/02.no-trapped/escape.ts，
  設計見 architecture/archive/2026-11-16-no-trapped-escape-design.md。
  三載具構圖不同，各有一份場景；斷點改變時以 :key 重掛 PaperStage。
-->
<script setup lang="ts">
import { bootViewport } from '~/utils/boot-viewport';
import {
  ESCAPE_CENTER_CUES,
  ESCAPE_CUES,
  ESCAPE_DARK_CUES,
  ESCAPE_MIDDLE_CUES,
  ESCAPE_TRACK_VH,
  escapeCaptionAnchored,
  escapeCaptionBelow,
  escapeCaptionBox,
  escapeCaptionText,
  escapeDeviceOf,
  escapePresence,
  escapeScene,
  type EscapeCue,
  type EscapeDevice,
  type EscapeLang,
} from '~/utils/02.no-trapped/escape';
import './NoTrappedEscape.scss';

const str = useCopy().noTrapped.escape;
const { locale } = useI18n();
const lang: EscapeLang = locale.value === 'en' ? 'en' : 'zh';

// prerender 不知道寬度，先出 pc；掛載後依寬度決定，之後只在跨斷點時換
const device = ref<EscapeDevice>('pc');
const debug = ref(false);
const onResize = () => {
  device.value = escapeDeviceOf(document.documentElement.clientWidth);
};
onMounted(() => {
  debug.value = new URLSearchParams(location.search).has('debug');
  // 開場 hydration 期間用 stable-vh plugin 剛量好的寬度（utils/boot-viewport.ts），不多逼一次整頁強制 layout
  const boot = bootViewport();
  if (boot) device.value = escapeDeviceOf(boot.width);
  else onResize();
  window.addEventListener('resize', onResize);
});
onBeforeUnmount(() => window.removeEventListener('resize', onResize));

const scene = computed(() => escapeScene(device.value));

/**
 * PC（中英文各一套）與 Pad 有稿的段落照 Figma 定位（設計畫布的比例）；
 * Pad 沒稿的段落依插畫往上推算（top 最小值＋bottom 錨點，寬度同插畫格、左緣對齊）；
 * Mob 腳踩水、走廊、逃跑、工廠大火依插畫定位（只給 top 或 top＋bottom，左右用 CSS 預設）；其他交給 CSS
 */
const captionStyle = (cue: EscapeCue, p: number) => {
  const v = escapePresence(cue, p);
  const base = { opacity: v, visibility: v > 0 ? 'visible' : 'hidden' } as const;
  const box = escapeCaptionBox(device.value, lang, cue);
  if (!box) return base;
  if (box.width) return { ...base, ...box, right: 'auto' };
  // --caption-top：同一個 top，給 --below 在矮畫面算要往上收多少（NoTrappedEscape.scss）
  return escapeCaptionBelow(device.value, cue) ? { ...base, ...box, '--caption-top': box.top } : { ...base, ...box };
};
</script>

<template>
  <div class="no-trapped-escape" :class="`no-trapped-escape--${device}`">
    <PaperStage
      :key="device"
      :scene="scene"
      :track-vh="ESCAPE_TRACK_VH"
      :debug="debug"
      :ga-view="{ term: 'no_trapped_escape', at: 0.05 }"
      lazy
    >
      <template #default="{ progress }">
        <p
          v-for="cue in ESCAPE_CUES"
          :key="cue"
          class="no-trapped-escape__caption"
          :class="{
            'no-trapped-escape__caption--dark': ESCAPE_DARK_CUES.includes(cue),
            'no-trapped-escape__caption--center': ESCAPE_CENTER_CUES.includes(cue),
            'no-trapped-escape__caption--middle': ESCAPE_MIDDLE_CUES.includes(cue),
            'no-trapped-escape__caption--anchored': escapeCaptionAnchored(device, cue),
            'no-trapped-escape__caption--below': escapeCaptionBelow(device, cue),
          }"
          :style="captionStyle(cue, progress)"
        >
          {{ escapeCaptionText(device, lang, cue, str[cue]) }}
        </p>
      </template>
    </PaperStage>
  </div>
</template>
