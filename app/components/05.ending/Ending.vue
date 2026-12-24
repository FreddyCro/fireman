<!--
  大圖 → 照片拼貼 → 最後一幕（照片淡出後淡入導購）。
  大圖是拼貼裡的一格，捲動時用 transform 從蓋滿前面的空位縮回自己的格子。
-->
<script setup lang="ts">
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  CAPTION,
  FINALE,
  FIRE_LOOP,
  HERO,
  HERO_DOCK,
  heroCaptionCover,
  heroCaptionX,
  heroDockStartLine,
  LAYOUTS,
  PHOTOS,
  revealLine,
  SUPPORT_REVEAL,
  supportRevealDelays,
  type Breakpoint,
} from '~/utils/05.ending/collage';
import { createRevealGate } from '~/utils/05.ending/reveal-gate';
import { TABLET_BREAKPOINTS } from '~/utils/constants';
import { getDeviceTypeByResolution } from '~/utils/get-device';
import { lineRootMargin, SCROLL_TIMING } from '~/utils/scroll-timing';
import { webpOf } from '~/utils/webp';
import { gaClickButton, gaSectionViewOnce } from '~/utils/tracking-event';
import './Ending.scss';

const str = useCopy().ending;
const assetUrl = useAssetUrl();

const BPS: Breakpoint[] = ['mob', 'pad', 'pc'];
const MQ_MOB = `(max-width: ${TABLET_BREAKPOINTS - 0.02}px)`;
const pct = (v: number, base: number) => `${((v / base) * 100).toFixed(3)}%`;

/** 各斷點的位置（框的 %）；沒列到＝不顯示 */
const photoVars = (id: string) => {
  const vars: Record<string, string | number> = {};
  for (const bp of BPS) {
    const { frame, stack } = LAYOUTS[bp];
    const i = stack.findIndex((r) => r.id === id);
    const r = stack[i];
    if (!r) {
      vars[`--d-${bp}`] = 'none';
      continue;
    }
    vars[`--d-${bp}`] = 'block';
    vars[`--l-${bp}`] = pct(r.x - frame.x, frame.w);
    vars[`--t-${bp}`] = pct(r.y - frame.y, frame.h);
    vars[`--w-${bp}`] = pct(r.w, frame.w);
    vars[`--ar-${bp}`] = `${r.w} / ${r.h}`;
    vars[`--z-${bp}`] = i + 1;
  }
  return vars;
};

const heroStyle = photoVars(HERO.id);

/** 圖說（見 collage.ts CAPTION）：以 id 對應；英文是空陣列＝都不顯示 */
const captionOf = new Map(str.captions.map((c) => [c.id, c.text]));
const capPad = (px = 0) => ({ '--cap-pad': `${px}px` });
const heroCaption = captionOf.get(HERO.id);
const rootStyle = { '--cap-lh': `${CAPTION.lineHeight}px`, '--cap-pad-mob': `${CAPTION.mobPad}px`, ...capPad(HERO.captionPad) };

const photos = PHOTOS.map((p) => ({
  ...p,
  alt: str.photos[p.id as keyof typeof str.photos] ?? '',
  caption: captionOf.get(p.id),
  style: { ...photoVars(p.id), ...capPad(p.captionPad) },
}));

const FINALE_RUN_VH = FINALE.holdVh + FINALE.outVh + FINALE.inVh + FINALE.afterVh;
const trackStyle = {
  '--run': FINALE_RUN_VH,
  ...Object.fromEntries(
    BPS.flatMap((bp) => {
      const { frame, stack } = LAYOUTS[bp];
      const gear = stack.find((r) => r.id === FINALE.id)!;
      return [
        [`--ratio-${bp}`, `${frame.w} / ${frame.h}`],
        [`--max-${bp}`, frame.maxW ? `${frame.maxW}px` : '100%'],
        [`--overlap-${bp}`, frame.overlap / frame.w],
        [`--support-top-${bp}`, pct(gear.y - frame.y + gear.h / 2, frame.h)],
      ];
    }),
  ),
};

const root = ref<HTMLElement | null>(null);
const heroSpacer = ref<HTMLElement | null>(null);
const heroCaptionEl = ref<HTMLElement | null>(null);
const track = ref<HTMLElement | null>(null);
const collage = ref<HTMLElement | null>(null);
const hero = ref<HTMLElement | null>(null);
const heroImg = ref<HTMLElement | null>(null);
const photoEls = ref<HTMLElement[]>([]);
// 上緣過觸發線（預設視窗中線）才淡入
const ioShown = useReveal(photoEls, { rootMargin: lineRootMargin(SCROLL_TIMING.focusLine), threshold: 0 });
// Pad 的線隨大圖縮小進度往下移（collage.ts PAD_REVEAL_LEAD），IntersectionObserver 做不到會動的線，改在捲動時自己比；
// null＝不是 Pad（或減少動態），照舊用 useReveal
const padShown = ref<boolean[] | null>(null);
const shown = computed(() => padShown.value ?? ioShown.value);
let dockSt: ScrollTrigger | null = null;

const finaleSupport = ref(false);
/** 導購文字依序淡入的時間（見 SUPPORT_REVEAL；彼此重疊，不等上一項淡完） */
const revealDelays = supportRevealDelays();
const supportStyle = {
  '--reveal-fade': `${SUPPORT_REVEAL.fadeMs}ms`,
  '--reveal-d1': `${revealDelays.title}ms`,
  '--reveal-d2': `${revealDelays.body}ms`,
  '--reveal-d3': `${revealDelays.cta}ms`,
};
/** 文字開始依時間差淡入：火球影片真的開始播（或逾時）才成立，見 reveal-gate.ts */
const textShown = ref(false);
const revealGate = createRevealGate({
  timeoutMs: revealDelays.fallbackStartMs,
  onReveal: () => {
    textShown.value = true;
  },
});
watch(finaleSupport, (v) => {
  if (v) gaSectionViewOnce('ending_support');
  if (!v) {
    // 離開導購：文字直接淡掉，作廢還沒放行的這次點火
    revealGate.reset();
    textShown.value = false;
  } else if (!fireMotion) {
    // 減少動態（不播影片）：文字隨導購直接出現
    textShown.value = true;
  }
  playFire(v);
});
let finaleSt: ScrollTrigger | null = null;

let ctx: gsap.Context | null = null;

// 動態火（1210 交件：從點火開始播一次，之後在 1 秒 07 格～4 秒 12 格＝片尾循環）：
// 導購出現（finaleSupport）時才從頭播；導購消失就停下並倒回開頭，下次出現再看一次點火。
// 第 0 格全黑、screen 疊掉＝看不到，所以火不跟捲動淡入、也不放封面圖（封面是成形的火球，會提早露餡；設計師回饋 1217），
// 點火就是火球出現。減少動態時不播影片，才補上封面圖、跟著捲動淡入（見 Ending.scss __fire）。
// 影片元素在導購淡入前就進到視窗了（透明），所以不能用「進入視窗」當開播時機；IntersectionObserver 只負責離開視窗時暫停。
const fireVideo = ref<HTMLVideoElement | null>(null);
let fireIo: IntersectionObserver | null = null;
let fireMotion = false;
/**
 * 播放被拒（iPhone 低耗電模式會擋所有自動播放，靜音也擋；或影片載入失敗）：改放成形火球的靜態圖。
 * 不能用 poster：currentTime 一動過 poster 就不再顯示，影片停在全黑的第 0 格＝看不到火（設計師回饋 12/24，iPhone 13 mini）。
 * 離開導購就收掉，下次進來再試播一次
 */
const fireBlocked = ref(false);
function playFire(show: boolean) {
  const v = fireVideo.value;
  if (!v || !fireMotion) return;
  fireBlocked.value = false;
  if (show) {
    const token = revealGate.arm();
    v.currentTime = 0;
    // play() 成功＝影片真的開始播，文字的時間差從這裡算；失敗或一直沒開始就等 revealGate 逾時
    void v
      .play()
      .then(() => revealGate.started(token))
      .catch((e: unknown) => {
        // AbortError＝還沒開始播就被 pause()（往回捲、離開視窗），不是被擋
        if (!finaleSupport.value || (e as DOMException)?.name === 'AbortError') return;
        fireBlocked.value = true;
        revealGate.started(token);
      });
  } else {
    v.pause();
    v.currentTime = 0;
  }
}
const onFireEnded = () => {
  const v = fireVideo.value;
  if (!v) return;
  v.currentTime = FIRE_LOOP.loopFrom;
  void v.play().catch(() => {});
};

onBeforeUnmount(() => {
  fireIo?.disconnect();
  revealGate.reset();
});

onMounted(() => {
  gsap.registerPlugin(ScrollTrigger);
  const t = track.value!;
  const c = collage.value!;
  const gear = c.querySelector<HTMLElement>('[data-finale]')!;

  // 拼貼用 sticky 定住（往回捲自然還原）；定住的位置在 Ending.scss __collage 的 top：
  // mob 最後一張照片（含圖說）貼齊畫面底部，pad、pc 照片中心在畫面中線
  let collageH = 0;
  let stickTop = 0;
  const measureFinale = () => {
    const gearC = gear.offsetTop + gear.offsetHeight / 2;
    // 圖說和它下方的留白在拼貼框外（照片下緣之下）；英文沒有圖說
    const caption = gear.querySelector('figcaption');
    const captionH = caption ? caption.offsetHeight + CAPTION.mobBelow : 0;
    collageH = c.offsetHeight;
    t.style.setProperty('--stick-h', `${collageH + captionH}px`);
    t.style.setProperty('--gear-c', `${gearC}px`);
    t.style.setProperty('--gear-below', `${collageH - gearC}px`);
    stickTop = parseFloat(getComputedStyle(c).top) || 0;
  };
  measureFinale();

  // 減少動態時也要看得到導購，所以不受 reduced-motion 影響
  const setOut = gsap.quickSetter(t, '--finale-out');
  const setIn = gsap.quickSetter(t, '--finale-in');
  const applyFinale = (self: ScrollTrigger) => {
    const vh = self.progress * FINALE_RUN_VH;
    const pIn = gsap.utils.clamp(0, 1, (vh - FINALE.holdVh - FINALE.outVh) / FINALE.inVh);
    setOut(gsap.utils.clamp(0, 1, (vh - FINALE.holdVh) / FINALE.outVh));
    setIn(pIn);
    // 照片淡完就點火（文字依時間差接著出現，見 SUPPORT_REVEAL）
    finaleSupport.value = pIn > 0;
  };
  finaleSt = ScrollTrigger.create({
    trigger: t,
    start: () => `top ${stickTop}px`,
    end: () => `bottom ${stickTop + collageH}px`,
    onRefreshInit: measureFinale,
    onUpdate: applyFinale,
    onRefresh: applyFinale,
  });

  // 大圖縮小定位；減少動態時也要做，否則空位是一塊黑。
  // 起點用函式才會在換視窗大小時重算，否則拉寬後大圖仍是舊寬度、兩側露黑；量 track 是因為拼貼 sticky 時位置會偏
  const dockFrom = () => {
    const h = hero.value!;
    const sp = heroSpacer.value!;
    return {
      x: sp.offsetLeft - c.offsetLeft - h.offsetLeft,
      y: sp.offsetTop - t.offsetTop - h.offsetTop,
      scale: sp.offsetWidth / h.offsetWidth,
    };
  };
  // 圖說跟著大圖左緣移動（見 collage.ts heroCaptionX）；英文沒有圖說
  const moveCaption = (self: ScrollTrigger) => {
    const el = heroCaptionEl.value;
    if (!el) return;
    const layout = LAYOUTS[getDeviceTypeByResolution()];
    const left = c.offsetLeft - heroSpacer.value!.offsetLeft;
    const k = c.offsetWidth / layout.frame.w;
    const px = (x: number) => left + (x - layout.frame.x) * k;
    const cover = heroCaptionCover(layout);
    const heroEnd = px(layout.stack.find((r) => r.id === HERO.id)!.x);
    gsap.set(el, { x: heroCaptionX(self.progress, heroEnd, cover && { left: px(cover.x), right: px(cover.x + cover.w) }) });
  };
  dockSt = gsap.fromTo(
    hero.value,
    { x: () => dockFrom().x, y: () => dockFrom().y, scale: () => dockFrom().scale },
    {
      x: 0,
      y: 0,
      scale: 1,
      ease: 'none',
      // 區間見 collage.ts HERO_DOCK：pc、mob 是 top top → bottom 25%；pad 往前推 start，距離比照 PC 16:9
      scrollTrigger: {
        trigger: heroSpacer.value,
        start: () => `top ${heroDockStartLine(getDeviceTypeByResolution(), innerHeight, heroSpacer.value!.offsetHeight)}px`,
        end: `bottom ${HERO_DOCK.endLine * 100}%`,
        scrub: true,
        invalidateOnRefresh: true,
        onUpdate: moveCaption,
        onRefresh: moveCaption,
      },
    },
  ).scrollTrigger!;

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    if (fireVideo.value) fireVideo.value.poster = assetUrl(`${FIRE_LOOP.src}.jpg`);
    return;
  }
  const v = fireVideo.value;
  if (v) {
    fireMotion = true;
    fireIo = new IntersectionObserver(([e]) => {
      // 回到視窗：導購還在就接著播（不重頭，避免捲一下就重點一次火）
      if (e?.isIntersecting) {
        if (finaleSupport.value) void v.play().catch(() => {});
      } else v.pause();
    });
    fireIo.observe(v);
    // 重新整理時可能已經停在導購（finaleSupport 在這之前就成立了）
    if (finaleSupport.value) playFire(true);
  }
  // Pad 照片淡入（見 padShown）：上緣在 revealLine 以上＝出現，往回捲到線下方再藏回去（同 useReveal）。
  // 縮小進度用 dockSt 的區間和目前捲動位置自己算，不必等 dockSt 這一格更新完
  const updatePadReveal = () => {
    if (getDeviceTypeByResolution() !== 'pad') {
      padShown.value = null;
      return;
    }
    const st = dockSt!;
    const p = st.end > st.start ? (scrollY - st.start) / (st.end - st.start) : 1;
    const line = revealLine('pad', innerWidth, innerHeight, p) * innerHeight;
    const next = photoEls.value.map((el) => el.getBoundingClientRect().top < line);
    const prev = padShown.value;
    if (!prev || next.some((v, i) => v !== prev[i])) padShown.value = next;
  };

  ctx = gsap.context(() => {
    // 建在 dockSt 之後：refresh 時 dockSt 的區間先算好。整段通過視窗都要比（拼貼 sticky 時照片仍在畫面上）
    ScrollTrigger.create({
      trigger: root.value!,
      start: 'top bottom',
      end: 'bottom top',
      onUpdate: updatePadReveal,
      onToggle: updatePadReveal,
      onRefresh: updatePadReveal,
    });
    // 只有大圖隨捲動縮放，其他照片不縮放（設計師回饋 12/24）。以空位當 trigger，不受縮小定位的 transform 影響
    gsap.fromTo(
      heroImg.value,
      { scale: 1.25 },
      { scale: 1, ease: 'none', scrollTrigger: { trigger: heroSpacer.value, start: 'top bottom', end: 'bottom top', scrub: true } },
    );
  }, root.value!);
});

onBeforeUnmount(() => {
  ctx?.revert();
  dockSt?.kill();
  finaleSt?.kill();
});
</script>

<template>
  <section id="ending" ref="root" class="sec-ending" :style="rootStyle">
    <!-- 大圖的圖說放在空位（滿版大圖）左下方：大圖本身會縮放，放在 figure 裡字會跟著縮；大圖縮小時由 moveCaption 帶著移動 -->
    <div ref="heroSpacer" class="sec-ending__hero">
      <p v-if="heroCaption" ref="heroCaptionEl" class="sec-ending__caption">{{ heroCaption }}</p>
    </div>

    <div ref="track" class="sec-ending__track" :class="{ 'sec-ending__track--support': finaleSupport, 'sec-ending__track--text': finaleSupport && textShown }" :style="trackStyle">
      <div ref="collage" class="sec-ending__collage">
        <figure ref="hero" class="sec-ending__photo sec-ending__photo--hero" :style="heroStyle">
          <!-- heroImg 要拿 <img> 做 GSAP，所以手寫 <picture>（同 UImg：webp 優先，原格式 fallback） -->
          <picture class="sec-ending__picture">
            <source :srcset="assetUrl(webpOf(HERO.src))" type="image/webp" />
            <img
              ref="heroImg"
              class="sec-ending__photo-img sec-ending__hero-img"
              :src="assetUrl(HERO.src)"
              :alt="str.hero.alt"
              :width="HERO.w"
              :height="HERO.h"
              loading="lazy"
            />
          </picture>
        </figure>
        <figure
          v-for="(p, i) in photos"
          :key="p.id"
          ref="photoEls"
          class="sec-ending__photo"
          :class="{ 'sec-ending__photo--shown': shown[i] }"
          :style="p.style"
          :data-finale="p.id === FINALE.id ? '' : undefined"
        >
          <picture class="sec-ending__photo-clip">
            <template v-if="p.srcMob">
              <source :media="MQ_MOB" :srcset="assetUrl(webpOf(p.srcMob))" type="image/webp" />
              <source :media="MQ_MOB" :srcset="assetUrl(p.srcMob)" />
            </template>
            <source :srcset="assetUrl(webpOf(p.src))" type="image/webp" />
            <img class="sec-ending__photo-img" :src="assetUrl(p.src)" :alt="p.alt" loading="lazy" />
          </picture>
          <figcaption v-if="p.caption" class="sec-ending__caption">{{ p.caption }}</figcaption>
        </figure>

        <div class="sec-ending__support" :aria-hidden="!finaleSupport" :style="supportStyle">
          <video
            v-show="!fireBlocked"
            ref="fireVideo"
            class="sec-ending__fire"
            :src="assetUrl(`${FIRE_LOOP.src}.mp4`)"
            :width="FIRE_LOOP.w"
            :height="FIRE_LOOP.h"
            role="img"
            :aria-label="str.fireAlt"
            muted
            playsinline
            preload="metadata"
            @ended="onFireEnded"
          />
          <img
            v-if="fireBlocked"
            class="sec-ending__fire sec-ending__fire--still"
            :src="assetUrl(`${FIRE_LOOP.src}.jpg`)"
            :width="FIRE_LOOP.w"
            :height="FIRE_LOOP.h"
            :alt="str.fireAlt"
          />
          <h2 class="sec-ending__title">{{ str.support.title }}</h2>
          <p class="sec-ending__body">{{ str.support.body }}</p>
          <a
            class="sec-ending__cta"
            :href="str.support.href"
            target="_blank"
            rel="noopener noreferrer"
            @click="gaClickButton('button', 'subscribe_support')"
          >
            {{ str.support.cta }}
            <svg class="sec-ending__cta-icon" viewBox="0 0 5 9" aria-hidden="true">
              <path d="M.5.25 4.75 4.5.5 8.75" fill="none" stroke="currentColor" stroke-width="1" />
            </svg>
          </a>
        </div>
      </div>
    </div>
  </section>
</template>
