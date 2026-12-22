// 開場 Loading 的全域狀態：hero 的 PaperStage（report-loading）回報素材載入進度，ui/AppLoading.vue 顯示。
// useState 讓 prerender 出來的 HTML 也帶著 Loading 畫面（預設還沒載完），JS 到之前不會先露出內容。
export function useLoading() {
  const state = useState('loading', () => ({ done: 0, total: 0, finished: false }));

  /** 素材載完 done／total 個；done ≥ total 即視為載完 */
  const report = (done: number, total: number) => {
    state.value = { done, total, finished: total > 0 && done >= total };
  };

  return { state: readonly(state), report };
}
