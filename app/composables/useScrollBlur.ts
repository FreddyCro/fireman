import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { getDeviceTypeByResolution } from '../utils/get-device';
import { blurAt, blurFilter, maxBlurFor, willChangeWith } from '../utils/scroll-blur';
import { leadScale } from '../utils/scroll-timing';

/**
 * 隨捲動從 blur(maxBlur) 清晰到 blur(0)（ui/BlurTitle、02 引言、04 引言共用）。
 * trigger 的 start → end 之間依進度變清楚，progress 到 clearAt 就全清；往回捲會再糊回去。
 * prefers-reduced-motion 時不做、直接清晰。
 *
 * 效能（utils/scroll-blur.ts）：半徑量化成 1px 一階、值沒變就不寫 style（10px 只重算約 10 次，原本每幀重算）；
 * 全清時寫 filter: none；Mob 起始半徑封頂 MOB_MAX_BLUR；will-change: filter 只在範圍內、還沒全清時才加。
 * 直接寫 element.style，不經 Vue 綁定，不會觸發元件 patch。
 */
export function useScrollBlur(
  target: Ref<HTMLElement | null>,
  trigger: Ref<HTMLElement | null>,
  opts: {
    maxBlur?: number;
    start?: string;
    end?: string;
    clearAt?: number;
    /**
     * pin 跑道提前進場（同 usePinFade 的 lead）：起點改成「跑道上緣在視窗頂往下 lead() px」、取代 start（原本應為 'top top'），
     * 全清的捲動距離（px）從新起點算、長度不變
     */
    lead?: () => number;
  } = {},
) {
  const { maxBlur = 10, start = 'top 85%', end = 'center 50%', clearAt = 1, lead } = opts;
  let st: ScrollTrigger | null = null;

  onMounted(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !target.value) return;
    gsap.registerPlugin(ScrollTrigger);
    const el = target.value;
    // CSS 原本的 will-change（PinText 的 opacity）；filter 由這裡依範圍加上、拿掉
    const baseWillChange = getComputedStyle(el).willChange;
    let leadPx = 0;
    let clear = clearAt;
    let max = maxBlur;
    let shown = NaN; // 目前寫在 style 上的半徑
    let promoted = false; // 目前 inline 有沒有加 will-change: filter
    const apply = (self: ScrollTrigger) => {
      const px = blurAt(self.progress, clear, max);
      if (px !== shown) {
        shown = px;
        el.style.filter = blurFilter(px);
      }
      const on = self.isActive && px > 0;
      if (on !== promoted) {
        promoted = on;
        el.style.willChange = willChangeWith(baseWillChange, on);
      }
    };
    const refresh = (self: ScrollTrigger) => {
      max = maxBlurFor(maxBlur, getDeviceTypeByResolution());
      if (lead) clear = clearAt * leadScale(leadPx, self.end - self.start - leadPx);
      apply(self);
    };
    st = ScrollTrigger.create({
      trigger: trigger.value,
      start: lead ? () => `top ${(leadPx = Math.max(0, lead()))}px` : start,
      end,
      onUpdate: apply,
      onToggle: apply,
      onRefresh: refresh,
    });
  });

  onBeforeUnmount(() => {
    st?.kill();
    st = null;
  });
}
