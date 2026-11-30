import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

export interface PinFadeOptions {
  /** 跑道進度 0 → fadeInTo：opacity 0 → 1 */
  fadeInTo?: number;
  /** 跑道進度 fadeOutAt → 1：opacity 1 → 0 */
  fadeOutAt?: number;
}

/** 跑道進度 → opacity：0 → fadeInTo 淡入、fadeOutAt → 1 淡出，中間完整顯示 */
export function pinFadeOpacity(p: number, { fadeInTo = 0.2, fadeOutAt = 0.8 }: PinFadeOptions = {}) {
  const fadeIn = fadeInTo > 0 ? p / fadeInTo : 1;
  const fadeOut = fadeOutAt < 1 ? (1 - p) / (1 - fadeOutAt) : 1;
  return Math.max(0, Math.min(1, fadeIn, fadeOut));
}

/**
 * pin 住的舞台「原地淡入、原地淡出」（ui/PinText、ui/BlurTitle 的 pin 模式共用）。
 * trigger 是跑道（裡面放 sticky 100svh 的舞台）：跑道貼頂才開始淡入，所以舞台進場、退場時都是透明的，
 * 看起來內容一直在畫面中央、不跟著捲動移動。opacity 綁捲動，往回捲會反向。
 * prefers-reduced-motion 時不做、維持完整顯示。
 *
 * 兩段接續（前一段淡出完、下一段立刻淡入）時，下一段的跑道要往上疊一個舞台高（margin-top: -100svh），
 * 否則中間會多出一整個視窗高的空白捲動。疊在一起時下一段的舞台會先從下方滑上來，所以它開場必須是透明的。
 */
export function usePinFade(target: Ref<HTMLElement | null>, trigger: Ref<HTMLElement | null>, opts: PinFadeOptions = {}) {
  let st: ScrollTrigger | null = null;

  onMounted(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !target.value) return;
    gsap.registerPlugin(ScrollTrigger);
    const setOpacity = gsap.quickSetter(target.value, 'opacity') as (v: number) => void;
    const apply = (self: ScrollTrigger) => setOpacity(pinFadeOpacity(self.progress, opts));
    st = ScrollTrigger.create({ trigger: trigger.value, start: 'top top', end: 'bottom bottom', onUpdate: apply, onRefresh: apply });
  });

  onBeforeUnmount(() => {
    st?.kill();
    st = null;
  });
}
