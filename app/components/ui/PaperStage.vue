<!-- sticky 舞台 + canvas。跑道高度 trackVh（stable-vh），舞台 100lvh；文字 overlay 由 slot 提供並拿到 progress。 -->
<script setup lang="ts">
import type { ModeOverride } from '~/utils/paper-scroll/scene';
import { usePaperScene } from '~/composables/usePaperScene';
import type { SceneConfig } from '~/utils/paper-scroll/types';

const props = withDefaults(
  defineProps<{
    scene: SceneConfig;
    trackVh?: number;
    debug?: boolean;
    lazy?: boolean;
    /** GA section_view：捲動進度到 at（0–1）時回報 term（見 useGaViewAt） */
    gaView?: { term: string; at: number };
    /**
     * 除錯用 trigger line（debug 時才顯示，類似 ScrollTrigger markers）：畫面正中間一條固定參考線，
     * 跑道上在進度 p 的位置各一條標記線，兩線重疊時捲動進度正好是 p
     */
    markers?: { p: number; label: string }[];
    /** 把首段素材的載入進度回報給開場 Loading（只有 hero 開，見 composables/useLoading.ts） */
    reportLoading?: boolean;
  }>(),
  {
    trackVh: 600,
    debug: false,
    lazy: false,
    reportLoading: false,
  },
);

const track = ref<HTMLElement | null>(null);
const stage = ref<HTMLElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const assetUrl = useAssetUrl();

const { target, progress, fps, viewport, designRect, elements, showClips, sequence, missing, setOverride } = usePaperScene({
  track,
  stage,
  canvas,
  scene: props.scene,
  assetUrl,
  lazy: props.lazy,
  onLoadProgress: props.reportLoading ? useLoading().report : undefined,
});

if (props.gaView) useGaViewAt(progress, props.gaView.term, props.gaView.at);

const override = ref<ModeOverride>('config');
watch(override, setOverride);
const showSafe = ref(true);

// overlay 只蓋在看得到的設計畫布上（contain 時是置中直欄），文字可用 cqw／cqh 跟著縮放
const overlayStyle = computed(() => {
  const r = designRect.value;
  return r ? { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` } : { inset: 0 };
});
</script>

<template>
  <div ref="track" class="paper-stage" :style="{ '--paper-track': trackVh }">
    <template v-if="debug && markers?.length">
      <!-- 捲動距離 = 跑道 − 舞台（同 usePaperScene）；標記放在 p × 捲動距離 + 半個舞台，捲到 p 時正好在畫面正中間 -->
      <div
        v-for="m in markers"
        :key="m.label"
        class="paper-stage__marker"
        :style="{ '--p': m.p }"
      >
        <span>{{ m.label }}（p {{ m.p.toFixed(3) }}）</span>
      </div>
    </template>
    <div ref="stage" class="paper-stage__stage">
      <canvas ref="canvas" class="paper-stage__canvas" />
      <div class="paper-stage__overlay" :style="overlayStyle"><slot :progress="progress" :sequence="sequence" :missing="missing" /></div>
      <div v-if="debug && markers?.length" class="paper-stage__marker-ref"><span>trigger line</span></div>
      <div
        v-if="debug && showSafe && viewport"
        class="paper-stage__safe"
        :style="{ height: `${viewport.safeHeight}px` }"
      />
      <PaperDebug
        v-if="debug"
        v-model:override="override"
        v-model:show-safe="showSafe"
        v-model:show-clips="showClips"
        :target="target"
        :progress="progress"
        :fps="fps"
        :viewport="viewport"
        :elements="elements"
      />
    </div>
  </div>
</template>

<style lang="scss">
.paper-stage {
  position: relative;
  height: stable-vh(var(--paper-track));

  &__stage {
    position: sticky;
    top: 0;
    height: 100vh;
    height: 100lvh; // 手機網址列收起時的高度；伸縮時不變，不會跳
    overflow: hidden;
    background: #000;
  }

  &__canvas {
    display: block;
    width: 100%;
    height: 100%;
  }

  &__overlay {
    position: absolute;
    container-type: size;
    pointer-events: none;
  }

  // 除錯 trigger line：跑道上的標記線（綠）與畫面正中間的參考線（洋紅）
  &__marker,
  &__marker-ref {
    position: absolute;
    left: 0;
    width: 100%;
    z-index: 20;
    pointer-events: none;

    span {
      position: absolute;
      right: 8px;
      bottom: 2px;
      padding: 1px 4px;
      font: 12px/1.4 monospace;
      color: #000;
    }
  }

  &__marker {
    top: calc(var(--p) * (100% - 100lvh) + 50lvh);
    border-top: 2px solid #00e676;

    span {
      background: #00e676;
    }
  }

  &__marker-ref {
    top: 50%;
    border-top: 2px dashed #ff00d4;

    span {
      right: auto;
      left: 8px;
      background: #ff00d4;
    }
  }

  // 安全區（網址列出現時也看得到的高度）底線
  &__safe {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    border-bottom: 1px dashed rgba(255, 0, 0, 0.7);
    pointer-events: none;
  }
}
</style>
