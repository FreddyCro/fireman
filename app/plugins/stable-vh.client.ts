// 固定高度單位（SCSS 的 stable-vh()／stable-svh()）：量 100lvh、100svh 寫進 <html> 的 --stable-vh、--stable-svh，
// 觸控裝置上只有寬度或 DPR 變才更新（App 內建瀏覽器的工具列伸縮不算），桌機任何 resize 都更新。
// 見 architecture/2026-12-09-inapp-webview-vh-design.md
//
// 檔名排在 gsap-config.client.ts 之後：ScrollTrigger 已 registerPlugin。
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  STABLE_SVH_VAR,
  STABLE_VH_VAR,
  measureSvh,
  stableUnit,
  stableVhUnit,
  watchViewport,
} from '~/utils/paper-scroll/viewport';
import { isVhDebug, mountVhDebug } from '~/utils/vh-debug';

export default defineNuxtPlugin(() => {
  let last: string | null = null;
  watchViewport((vp) => {
    const vh = stableVhUnit(vp);
    const svh = stableUnit(measureSvh());
    if (`${vh} ${svh}` === last) return;
    const style = document.documentElement.style;
    style.setProperty(STABLE_VH_VAR, vh);
    style.setProperty(STABLE_SVH_VAR, svh);
    // 第一次寫入的值就是當下的 lvh、svh，版面沒變；之後跑道長度變了，觸發點要重算
    if (last !== null) ScrollTrigger.refresh();
    last = `${vh} ${svh}`;
  });
  // 真機數值面板：網址加 ?vhdebug
  if (isVhDebug(location.search)) mountVhDebug();
});
