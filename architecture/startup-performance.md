# 開場效能

開場主執行緒（hydration、hero 動畫）要盡量短：低階手機上一段 long task 就是好幾秒卡住。
這份記錄為了減輕開場負擔做的調整、各自的前提，以及新增 section、字重、追蹤碼時要注意的地方。

## 下半部延後 hydration

`app/pages/index.vue`：03 violation、04 manpower、05 ending 用 `<LazyXxx :hydrate-on-visible>`。
設定、例外都在 `app/utils/lazy-sections.ts`。

- SSR／generate 的 HTML 照常完整輸出，延後的只有 JS（元件 chunk、mounted 裡的量測、ScrollTrigger、捲動綁定）。
- 離視窗還有 5 個視窗高（`LAZY_SECTION_MARGIN`）就開始 hydrate，正常閱讀、快速滑動都在捲到之前完成。
- IntersectionObserver 的 root 指定本頁 document：被嵌在 iframe 時 rootMargin 才有效（否則會被 iframe 可視範圍裁掉）。
- mounted 才量的版面調整（圖表 pin 後的 tail、拼貼的 `--gear-c` 等）會讓該段高度差幾十到幾百 px。
  正常往下讀時發生在視窗下方，讀者看不到。兩個會「跳到下面」的入口另外處理：
  - 換語言保留進度（`plugins/qa-scroll.client.ts`）：有錨點時呼叫 `eagerSections()`，一開始就全部 hydrate，等都 hydrate 完才捲。
  - 漢堡選單跳章節（`ui/AppMenuAnchor.vue`）：跳完等目標上方的延後 section hydrate 完再對一次位置（Chrome 有捲動錨定會自己補，Safari 不一定）。
- 驗證過：延後 hydrate 完的版面和一開始全部 hydrate 的版面（各 section 位置、高度）在 mob／pad 完全相同。

新增 section 時：放在 03 之後的，比照用 `<LazyXxx>`，並加進 `LAZY_SECTIONS`；在首屏或 02 的維持一般元件。

## 不預取鄉鎮界圖資

Nuxt 預設對動態 import 的 chunk 輸出 `<link rel="prefetch">`。
04 的 `tw-towns-full.json`（約 500 KB）與 `topojson-client` 只在地圖接近畫面時才 import（`useTaiwanTowns` 的 `whenNear`），
`nuxt.config.ts` 的 `build:manifest` hook 把它們的 prefetch 關掉。延後 hydration 的 section chunk 照常預取（小、捲到時要快）。

## 開場的強制 layout

`plugins/stable-vh.client.ts` 量完視窗後把 `--stable-vh` 寫進 `<html>`，整頁跑道高度都綁這個變數；
之後任何元件再讀 `clientWidth` 等，瀏覽器都要同步重算整頁 layout。
hero 與 02 逃生場景在 hydration 期間改用 plugin 剛量好的寬高（`utils/boot-viewport.ts`，hydration 完成或 resize 就失效），
讓那次 layout 和 hydration 的 DOM 變動合併。新寫的元件在 setup／mounted 需要視窗寬高時，先用 `bootViewport()`。

## 字重

Google Fonts 只列實際用到的字重（清單與盤點方式見 `nuxt.config.ts` 的註解）。新樣式用了沒列的字重，
瀏覽器會落到最接近的字重而不是報錯，要回去補。

## 第三方追蹤碼

等 `window.load` ＋閒置才插入外部腳本，佇列照常同步建立、事件不會漏。細節見 `ga-events.md` 的「延後載入」。
