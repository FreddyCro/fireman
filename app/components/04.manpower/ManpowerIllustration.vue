<!--
  04 小分隊日常插畫（設計稿 pc 2423:5598、pad 2423:26591、mob 2423:16354；分鏡 2945:865037）。
  跑道依 SQUAD_BEATS 的 weight 分段，舞台 sticky 100svh：說明在上（逐句淡入淡出）、插畫在下。
  插畫是九張完整原圖疊在同一層，鏡頭（放大／橫移）是整層的 transform，換圖是疊層內的交叉淡化；
  兩張背景相同、套同一個 transform，橫移時背景始終對齊（見 utils/04.manpower/illustration.ts）。
  進段時依分鏡播一次（時間驅動，比照屏東地圖）：往下捲照設計的順序，往回捲或跳段直接補間到該段的狀態。
-->
<script setup lang="ts">
import { gsap } from 'gsap';
import { useStepTrack } from '~/composables/04.manpower/useStepTrack';
import {
  FULL,
  SQUAD_BEATS,
  SQUAD_PICS,
  SQUAD_TIMING,
  SQUAD_TRACK_WEIGHT,
  beatAt,
  cameraTransform,
  sameCamera,
  squadPicSrc,
} from '~/utils/04.manpower/illustration';
import type { Camera, SquadPic } from '~/utils/04.manpower/illustration';
import { SCROLL_TIMING } from '~/utils/scroll-timing';
import './ManpowerIllustration.scss';

const props = defineProps<{ lines: string[] }>();

const track = ref<HTMLElement | null>(null);
const { progress } = useStepTrack(track, 1);
const active = computed(() => beatAt(progress.value));
const beat = computed(() => SQUAD_BEATS[active.value]!);
const activeLine = computed(() => Math.min(beat.value.text, props.lines.length - 1));

// ── 鏡頭與換圖的狀態（gsap 補間 reactive 物件）──
const first = SQUAD_BEATS[0]!;
const cam = reactive<Camera>({ ...first.cam });
const opacity = reactive(Object.fromEntries(SQUAD_PICS.map((p) => [p, p === first.pic ? 1 : 0])) as Record<SquadPic, number>);
// 交叉淡化時新圖疊在最上面淡入，淡入完成才把舊圖關掉：不會兩張都半透明而透出黑底
const zIndex = reactive(Object.fromEntries(SQUAD_PICS.map((p) => [p, 0])) as Record<SquadPic, number>);
let zTop = 0;

const layerStyle = computed(() => ({ transform: cameraTransform(cam) }));

const reduced = ref(false);
let tl: gsap.core.Timeline | null = null;
let loopTl: gsap.core.Timeline | null = null;
// 無限循環只在跑道看得到時跑：捲過插畫段後 active 停在最後一段（帶 loop），不停掉會一路補間到離開頁面
let onScreen = true;
let io: IntersectionObserver | null = null;

/** 把 pic 淡入到最上層，完成後其他圖歸零 */
function fadeTo(t: gsap.core.Timeline, pic: SquadPic, duration: number, at: gsap.Position) {
  t.call(() => (zIndex[pic] = ++zTop), [], at);
  t.fromTo(opacity, { [pic]: opacity[pic] }, { [pic]: 1, duration, ease: 'none' }, '<');
  t.call(() => {
    for (const p of SQUAD_PICS) if (p !== pic) opacity[p] = 0;
  });
}

/** 7-1 ↔ 7-2：loop 圖在上層淡入、停留、淡出，底下的 pic 一直是 1 */
function startLoop(pic: SquadPic, loop: SquadPic) {
  const { fade, loopHold } = SQUAD_TIMING;
  opacity[pic] = 1;
  zIndex[pic] = ++zTop;
  zIndex[loop] = ++zTop;
  opacity[loop] = 0;
  loopTl = gsap
    .timeline({ repeat: -1, delay: loopHold, paused: !onScreen })
    .to(opacity, { [loop]: 1, duration: fade, ease: 'none' })
    .to(opacity, { [loop]: 0, duration: fade, ease: 'none' }, `+=${loopHold}`)
    .to({}, { duration: loopHold });
}

function stopAll() {
  tl?.kill();
  loopTl?.kill();
  tl = loopTl = null;
}

/** 直接定位到某段的最終狀態（減少動態、初始化） */
function snap(i: number) {
  const b = SQUAD_BEATS[i]!;
  stopAll();
  Object.assign(cam, b.cam);
  for (const p of SQUAD_PICS) opacity[p] = p === b.pic ? 1 : 0;
  zIndex[b.pic] = ++zTop;
}

watch(active, (next, prev) => {
  if (reduced.value) return snap(next);
  stopAll();
  const b = SQUAD_BEATS[next]!;
  const { camera, fade, hold } = SQUAD_TIMING;
  const ease = 'power2.inOut';
  const t = gsap.timeline({ onComplete: () => b.loop && startLoop(b.pic, b.loop) });
  tl = t;

  if (next === prev + 1) {
    // 往下一格：照分鏡
    const entry = b.zoomIn ? FULL : b.cam;
    const moving = !sameCamera(cam, entry);
    if (moving && sameCamera(entry, FULL)) {
      // 4-1 → 5-1：先縮回原圖，再淡出接下一張
      t.to(cam, { ...entry, duration: camera, ease });
      fadeTo(t, b.pic, fade, '>');
    } else if (moving) {
      // 橫移：鏡頭移動的同時交叉淡化
      t.to(cam, { ...entry, duration: camera, ease }, 0);
      fadeTo(t, b.pic, camera, 0);
    } else {
      fadeTo(t, b.pic, fade, 0);
    }
    // 2-1、5-2：同一張圖停 1 秒後放大
    if (b.zoomIn) t.to(cam, { ...b.cam, duration: camera, ease }, `>+${hold}`);
  } else {
    // 往回捲、或一次跳好幾格：鏡頭與換圖同時補間到該段的最終狀態
    t.to(cam, { ...b.cam, duration: camera, ease }, 0);
    fadeTo(t, b.pic, fade, 0);
  }
});

onMounted(() => {
  reduced.value = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // 重新整理時可能已經在跑道中間：直接定位，不播
  if (active.value !== 0) snap(active.value);
  if (!track.value) return;
  io = new IntersectionObserver(([entry]) => {
    onScreen = !!entry?.isIntersecting;
    if (onScreen) loopTl?.resume();
    else loopTl?.pause();
  });
  io.observe(track.value);
});
onBeforeUnmount(() => {
  io?.disconnect();
  stopAll();
});
</script>

<template>
  <div ref="track" class="mp-illustration" :style="{ '--steps': SQUAD_TRACK_WEIGHT, '--step-vh': SCROLL_TIMING.manpower.squadStepVh }">
    <figure class="mp-illustration__stage">
      <figcaption class="mp-illustration__lines">
        <p
          v-for="(line, i) in lines"
          :key="i"
          class="mp-illustration__line"
          :class="{ 'mp-illustration__line--active': i === activeLine }"
          :aria-hidden="i !== activeLine"
        >
          {{ line }}
        </p>
      </figcaption>
      <div class="mp-illustration__frame">
        <div class="mp-illustration__layer" :style="layerStyle">
          <div
            v-for="pic in SQUAD_PICS"
            :key="pic"
            class="mp-illustration__pic"
            :style="{ opacity: opacity[pic], zIndex: zIndex[pic] }"
          >
            <UPic
              classname="mp-illustration__img"
              :src="squadPicSrc(pic)"
              :use-prefix="false"
              :srcset="['mob']"
              default="mob"
              :use2x="false"
              alt=""
            />
          </div>
        </div>
      </div>
    </figure>
  </div>
</template>
