// section_view 的另一個觸發來源：捲動進度到門檻就回報一次。
// 給被 pin 的舞台用（PaperStage 的 hero／逃生場景、火災圖表）—— 它們在跑道上恆在視窗內，
// 「進入視窗」說明不了讀者看到哪裡，要看既有 ScrollTrigger 的進度。
// 一般流的段落改用 v-ga-view（plugins/ga-section-view.ts）。
import type { WatchSource } from 'vue';
import { gaSectionViewOnce } from '~/utils/tracking-event';

/** progress 達到 at（0–1）時送一次 section_view；去重由 gaSectionViewOnce 負責 */
export function useGaViewAt(progress: WatchSource<number>, term: string, at: number) {
  const stop = watch(progress, (p) => {
    if (p < at) return;
    gaSectionViewOnce(term);
    stop();
  });
}
