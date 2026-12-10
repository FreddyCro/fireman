// pin 圖表跑完、舞台解除鎖定後，下方內容要「往上接」：舞台是 100svh、圖置中，圖下方的空白會變成一大段黑。
// 量出舞台底 → 圖最後一個看得到的元素（end）底緣的距離 tail，元件把根元素 margin-bottom 設成 -tail，
// 後面內容原本的上間距（40px）就從 end 底緣算起（1210 設計回饋：工廠柱狀圖、各國人力表都是 40px）。
// 跑道（track）高度不變，後面內容只是在最後一段捲上來、疊在舞台下方的空白上。
//
// 版面改了會讓後面所有觸發點位移，tail 有變就 ScrollTrigger.refresh()。
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { Ref } from 'vue';
import { watchViewport } from '~/utils/paper-scroll/viewport';

export function usePinTail(stage: Ref<HTMLElement | null>, end: Ref<HTMLElement | null>) {
  const tail = ref(0);
  let raf = 0;
  let stop: (() => void) | null = null;

  const measure = () => {
    cancelAnimationFrame(raf);
    // 等元件自己的 measure（同一個 resize 觸發）改完縮放、Vue 更新 DOM 後再量
    void nextTick(() => {
      raf = requestAnimationFrame(() => {
        if (!stage.value || !end.value) return;
        const gap = stage.value.getBoundingClientRect().bottom - end.value.getBoundingClientRect().bottom;
        const next = Math.max(0, Math.round(gap));
        if (next === tail.value) return;
        tail.value = next;
        void nextTick(() => ScrollTrigger.refresh());
      });
    });
  };

  onMounted(() => {
    stop = watchViewport(measure);
  });
  onBeforeUnmount(() => {
    stop?.();
    cancelAnimationFrame(raf);
  });

  /** 根元素的 style：margin-bottom 往上拉 tail */
  const tailStyle = computed(() => ({ marginBottom: `${-tail.value}px` }));
  return { tail, tailStyle, measure };
}
