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
  正常往下讀時發生在視窗下方，讀者看不到。會「跳到下面」的入口另外處理（見下一節）：
  - 換語言保留進度（`plugins/qa-scroll.client.ts`）：有錨點時呼叫 `eagerSections()`，一開始就全部 hydrate，等都 hydrate 完才捲。
  - 重新整理／上一頁回來、帶 hash 進站（同一支 plugin）：`eagerSections(upTo)` 只提早到目標那一段，等它們 hydrate 完才捲。
  - 漢堡選單跳章節（`ui/AppMenuAnchor.vue`）：跳完等目標上方的延後 section hydrate 完再對一次位置（Chrome 有捲動錨定會自己補，Safari 不一定）。
- 驗證過：延後 hydrate 完的版面和一開始全部 hydrate 的版面（各 section 位置、高度）在 mob／pad 完全相同。

新增 section 時：放在 03 之後的，比照用 `<LazyXxx>`，並加進 `LAZY_SECTIONS`；在首屏或 02 的維持一般元件。

## ScrollTrigger 重算與落點（1224）

1223 production 複測：帶 `#manpower` 直接開、重新整理還原位置，落點被推 58～246 px；
1224 量測：1920×1080 程式快速跳到中段，ScrollTrigger 偏約 133 px，觸發一次 resize 就好。dev 上重現、量到的原因有三個。

### 原因

1. **hydrate 時單獨建立的觸發點照「當下捲動位置」量。** `ScrollTrigger.refresh()`（整頁）會先把頁面捲回頂端、
   還原各動畫再量；但頁面載入後才 `create()` 的觸發點只對自己 refresh，不捲回頂端。讀者已經在 section 裡
   （帶 hash、重新整理、程式跳過來）時，sticky 舞台、縮放中的拼貼會讓量到的位置偏掉：
   1920×1080 跳到 05 大圖下方 3000 px，05 照片視差三個觸發點偏 998 px。
2. **案例區（`ui/CaseStory`）高度會變，沒有人通知 ScrollTrigger。** 素材跨過中線放大（active）會推動下方，
   hydrate 後量到 `--intro-h`／`--lead-h` 也會改高度；最後一張停在放大狀態，所以「讀過」和「沒讀過」的高度不同。
   後面已經建好的觸發點（03 工廠圖表、04、05）就差這麼多：03 第一個案例 PC 1280／1920 +137、768 +233、375 +50 px；
   正常往下讀到 03 圖表開頭時兩個案例合計偏 266 px（1920），要等 04 hydrate 時 `usePinTail` 的 refresh 才順便修好。
   375 帶 hash 進站時 02、03 案例的 `--intro-h` 讓後面 11 個觸發點偏 20／84 px。
3. **瀏覽器只還原像素、只照 SSR 版面跳 hash。** 上方段落 hydrate 後高度會變（03 圖表 tail：1920 −261、768 −234 px），
   Chrome 的捲動錨定多半會補，但不一定（1280 帶 `#manpower` 偏 81、375 偏 58 px），Safari 沒有捲動錨定（1920 偏 261 px）；
   重新整理時案例區又收回沒讀過的高度，像素還原實測偏 139（1920，04 中段）、213（1920，05）、319（1280）、509（768）、313～550 px（375）。

### 做法

- **lazy section hydrate 完排一次整頁 refresh**（`pages/index.vue` `onHydrated`）：nextTick ＋ rAF（等 tail 等 mounted 量測）後
  `ScrollTrigger.refresh(true)`。`true` 是 ScrollTrigger 的 safe 版：0.2 秒防抖（幾段一起 hydrate 只算一次），
  讀者正在捲動就等 scrollEnd 才算。
- **案例區高度一變就排 refresh**（`CaseStory.vue` `onRootResize`）：ResizeObserver 看根元素，高度和上次不同才排
  `ScrollTrigger.refresh(true)`；active 的 transition 每一格都會回報，防抖後跑完才算一次。
- 不用強制版 `ScrollTrigger.refresh()`：捲動當下重算雖然不會推動版面（頁面沒有 ScrollTrigger pin，refresh 只重算觸發點），
  但沒有必要在讀者手指還在滑的那一格做。refresh 一次 25 個觸發點約 2～4 ms（PC dev），375 從頭讀到尾整頁共 8 次（含原本 tail 的）。
- **落點**（`plugins/qa-scroll.client.ts`，原本只管換語言）：
  - 重新整理、上一頁／下一頁回到同一頁：離開時（`pagehide`）用 `captureAnchor` 記下錨點（`RELOAD_STORAGE_KEY`），
    回來照錨點對回去（`reloadAnchor` 只認 `reload`、`back_forward` 且 pathname 相同），不用瀏覽器的像素還原。
  - 帶 hash：目標元素的位置和漢堡選單同一支（`anchorScrollTop`，有 `data-anchor-at` 的章節大標落在大標完整顯示處，
    section 等其他元素就是頂端，同瀏覽器原生）。
  - 只提早 hydrate 到目標那一段（`lazySectionsThrough`＋`eagerSections(upTo)`），後面的照常延後；換語言維持全部提早。
  - 等目標以上的段落 hydrate、load、字型後才捲，400ms 後再校正一次；等待期間 `ResizeObserver(document.body)` 一變就立刻對回去
    （layout 之後、paint 之前，Loading 遮罩比 hydrate 早淡出時也看不到被推開的那一格）。讀者自己捲了就不動。

### 驗證（dev，同源 iframe；375、768 隱藏捲軸模擬手機，1920、1280 保留 Windows 捲軸；「無錨定」＝ `overflow-anchor: none` 模擬 Safari）

| 情境 | 改前 | 改後 |
|---|---|---|
| `/#manpower` 1920 無錨定／1280／768 無錨定／375 | −261／−81／−234／−58 px | 0（四種尺寸、有無錨定都是 0） |
| `/en#manpower` 1920 無錨定、375；`/#ending` 1920 無錨定 | — | 0 |
| `/#manpower-title` 1280 無錨定、375 | 大標跑道頂端（透明） | 同漢堡選單（`data-anchor-at`） |
| 重新整理 04 中段 1920／1280／768／375 | −139／−319／−509／−313～−550 px | 0／0／0／−1 |
| 重新整理 05 中段 1920、375 無錨定；`/en` 1280 無錨定；`/#manpower` 捲走後重新整理 | +213／−128／−385／— | 0／−1／0／0 |
| 程式跳到 03 案例 1920／1280／768／375 | 03 圖表 +137／+137／+233／+50 | 0 |
| 程式跳到 05 大圖下方 3000 px（1920） | 05 照片 −998 | 0 |
| 正常往下讀到 03 圖表開頭（1920，04 還沒 hydrate） | 03 圖表 +266 | 0 |

「0」＝等 refresh 之後，所有觸發點的 start／end 和再強制 refresh 一次完全相同。
從頭慢捲到尾、往回捲、每 16ms 跳 4000 px 快捲，各檢查點都是 0、沒有錯誤；漢堡選單跳 03、04 大標、換語言保留進度照舊對準；
03、04 大標 `enterEarly` 起點仍是「上一段底緣在視窗一半」；Pad 拼貼照片仍隨捲動依序出現。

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
