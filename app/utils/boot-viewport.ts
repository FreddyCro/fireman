// 開場時 plugins/stable-vh.client.ts 量到的 documentElement.clientWidth／clientHeight，給 hydration 期間的元件直接用。
//
// 為什麼：stable-vh 量完會把 --stable-vh 寫進 <html>，整頁跑道的高度都綁這個變數；之後任何元件再讀 clientWidth，
// 瀏覽器都得同步重算一次整頁 style＋layout（強制 layout，手機上幾十到上百 ms）。
// 寫入變數不會改變視窗寬高，所以 hydration 期間直接拿剛才量到的值，讓那次 layout 留到瀏覽器正常出圖時、
// 和 hydration 的 DOM 變動合併成一次。
//
// 只在開場有效：hydration 完成（app:suspense:resolve）或視窗 resize 就清掉；拿不到（null）就照舊自己讀。

let snap: { width: number; height: number } | null = null;

const clear = () => {
  snap = null;
};

/** plugins/stable-vh.client.ts 第一次量完時呼叫；回傳清除函式（hydration 完成時呼叫） */
export function setBootViewport(width: number, height: number) {
  snap = { width, height };
  window.addEventListener('resize', clear, { once: true });
  return clear;
}

/** 開場（hydration 完成前）量到的視窗寬高；已過期回傳 null */
export function bootViewport() {
  return snap;
}
