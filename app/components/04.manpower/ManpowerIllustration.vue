<!--
  04 小分隊日常插畫（設計稿 pc 2423:5598、pad 2423:26591、mob 2423:16354；分鏡 2945:865037）。
  跑道依 SQUAD_BEATS 的 weight 分段，舞台 sticky 100svh：說明在上（逐句淡入淡出）、插畫在下。
  插畫是十張完整原圖疊在同一層，鏡頭（放大／橫移）是整層的 transform，換圖是疊層內的交叉淡化；
  兩張背景相同、套同一個 transform，橫移時背景始終對齊（見 utils/04.manpower/illustration.ts）。
  進段時依分鏡播一次（時間驅動，比照屏東地圖）：往下捲照設計的順序，往回捲或跳段直接補間到該段的狀態。
  外框四邊做顆粒淡出（同超哥故事的 STAIR_EDGE），遮罩固定在框上、不跟鏡頭縮放，放大後邊緣也不會變銳利。
  #140 內文跟上：量插畫框下方的空白寫進 --mp-illus-tail，跑道用負 margin 吃掉，pin 放開時下一段內文在插畫下方 80。
-->
<script setup lang="ts">
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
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
  squadStageTail,
} from '~/utils/04.manpower/illustration';
import type { Camera, SquadPic } from '~/utils/04.manpower/illustration';
import { STAIR_EDGE, edgeMaskCanvas } from '~/utils/paper-scroll/edge-mask';
import { SCROLL_TIMING } from '~/utils/scroll-timing';
import './ManpowerIllustration.scss';

const props = defineProps<{ lines: string[] }>();

const track = ref<HTMLElement | null>(null);
const stage = ref<HTMLElement | null>(null);
const caption = ref<HTMLElement | null>(null);
const frame = ref<HTMLElement | null>(null);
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

// ── 外框邊緣顆粒淡出：依框的裝置像素尺寸產生遮罩，轉成 blob URL 當 CSS mask-image（框改尺寸才重畫）──
const maskUrl = ref('');
let maskKey = '';
let maskObs: ResizeObserver | null = null;
function updateMask() {
  const el = frame.value;
  if (!el) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const size = Math.round(el.clientWidth * dpr);
  const key = `${size}`;
  if (!size || key === maskKey) return;
  maskKey = key;
  edgeMaskCanvas(size, size, STAIR_EDGE).toBlob((blob) => {
    if (!blob || key !== maskKey) return;
    if (maskUrl.value) URL.revokeObjectURL(maskUrl.value);
    maskUrl.value = URL.createObjectURL(blob);
  });
}
const frameStyle = computed(() => (maskUrl.value ? { '--mask': `url(${maskUrl.value})` } : undefined));

// ── #140 內文跟上插畫：框下方的空白（說明行數隨語言、寬度、字型變，只能量）──
// 直接寫在跑道上（不走 reactive style）：onMounted 當下就生效，後面段落建 ScrollTrigger 時版面已經是對的；
// 之後字型載入、轉向等改變了空白，下方段落位置跟著動，要 refresh 觸發點
let tail: number | null = null;
let tailObs: ResizeObserver | null = null;
function updateTail() {
  const el = track.value;
  const st = stage.value;
  const fr = frame.value;
  if (!el || !st || !fr) return;
  // 用 rect 保留小數（offset 是整數，間距會差 1px）；舞台與框本身沒有 transform（鏡頭在框內的疊層）
  const s = st.getBoundingClientRect();
  const next = squadStageTail(s.height, fr.getBoundingClientRect().bottom - s.top);
  if (next === tail) return;
  const changed = tail !== null;
  tail = next;
  el.style.setProperty('--mp-illus-tail', `${next}px`);
  if (changed) ScrollTrigger.refresh();
}

/**
 * 把 pic 淡入到最上層，完成後其他圖歸零。
 * from：起始透明度，預設取建 timeline 當下的值；排在前一段淡化之後的（4-2）要給 0，當下的值可能是上一輪留下的 1
 */
function fadeTo(t: gsap.core.Timeline, pic: SquadPic, duration: number, at: gsap.Position, from = opacity[pic]) {
  t.call(() => (zIndex[pic] = ++zTop), [], at);
  t.fromTo(opacity, { [pic]: from }, { [pic]: 1, duration, ease: 'none', immediateRender: false }, '<');
  t.call(() => {
    for (const p of SQUAD_PICS) if (p !== pic) opacity[p] = 0;
  });
}

/** 7-1 ↔ 7-2：loop 圖在上層淡入、停留、淡出，底下的 pic 一直是 1 */
function startLoop(pic: SquadPic, loop: SquadPic) {
  const { loopFade: fade, loopHold } = SQUAD_TIMING;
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
  const pic = b.then ?? b.pic;
  for (const p of SQUAD_PICS) opacity[p] = p === pic ? 1 : 0;
  zIndex[pic] = ++zTop;
}

watch(active, (next, prev) => {
  if (reduced.value) return snap(next);
  stopAll();
  const b = SQUAD_BEATS[next]!;
  const { camera, fade, hold, swapHold, swapFade } = SQUAD_TIMING;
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
  // 4-1：到位後停 swapHold（0.3 秒），自動換成 4-2（往回捲進這段也一樣先看到 4-1 再換）
  if (b.then) fadeTo(t, b.then, swapFade, `>+${swapHold}`, 0);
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
  updateMask();
  maskObs = new ResizeObserver(updateMask);
  if (frame.value) maskObs.observe(frame.value);
  updateTail();
  tailObs = new ResizeObserver(updateTail);
  for (const el of [stage.value, caption.value, frame.value]) if (el) tailObs.observe(el);
});
onBeforeUnmount(() => {
  io?.disconnect();
  maskObs?.disconnect();
  tailObs?.disconnect();
  if (maskUrl.value) URL.revokeObjectURL(maskUrl.value);
  stopAll();
});
</script>

<template>
  <div ref="track" class="mp-illustration" :style="{ '--steps': SQUAD_TRACK_WEIGHT, '--step-vh': SCROLL_TIMING.manpower.squadStepVh }">
    <figure ref="stage" class="mp-illustration__stage">
      <figcaption ref="caption"class="mp-illustration__lines">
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
      <div ref="frame" class="mp-illustration__frame" :class="{ 'mp-illustration__frame--masked': maskUrl }" :style="frameStyle">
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
