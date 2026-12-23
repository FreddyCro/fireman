import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { leadScale } from '../utils/scroll-timing'; // 相對路徑：test/ 直接 import 這支（vitest 沒有 ~ alias）

export interface PinFadeOptions {
  /** 跑道進度 0 → fadeInTo：opacity 0 → 1 */
  fadeInTo?: number;
  /** 跑道進度 fadeOutAt → 1：opacity 1 → 0 */
  fadeOutAt?: number;
}

export interface PinFadeLead {
  /**
   * 提前進場：回傳跑道上緣在視窗頂往下多少 px 時就開始淡入（ScrollTrigger refresh 時重算）。
   * 沒給＝貼頂才開始（原地淡入）。給了之後淡入長度（px）不變、淡出位置不變，舞台在貼頂前邊往上滑邊淡入。
   */
  lead?: () => number;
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
export function usePinFade(
  target: Ref<HTMLElement | null>,
  trigger: Ref<HTMLElement | null>,
  opts: PinFadeOptions & PinFadeLead = {},
) {
  let st: ScrollTrigger | null = null;

  onMounted(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !target.value) return;
    gsap.registerPlugin(ScrollTrigger);
    const setOpacity = gsap.quickSetter(target.value, 'opacity') as (v: number) => void;
    const { fadeInTo = 0.2, fadeOutAt = 0.8, lead } = opts;
    // lead：起點提前 leadPx，淡入、淡出比例換到新範圍（leadScale）
    let leadPx = 0;
    let fade: PinFadeOptions = { fadeInTo, fadeOutAt };
    const apply = (self: ScrollTrigger) => setOpacity(pinFadeOpacity(self.progress, fade));
    const refresh = (self: ScrollTrigger) => {
      if (lead) {
        const k = leadScale(leadPx, self.end - self.start - leadPx);
        fade = { fadeInTo: fadeInTo * k, fadeOutAt: 1 - (1 - fadeOutAt) * k };
      }
      apply(self);
    };
    st = ScrollTrigger.create({
      trigger: trigger.value,
      start: lead ? () => `top ${(leadPx = Math.max(0, lead()))}px` : 'top top',
      end: 'bottom bottom',
      onUpdate: apply,
      onRefresh: refresh,
    });
  });

  onBeforeUnmount(() => {
    st?.kill();
    st = null;
  });
}
