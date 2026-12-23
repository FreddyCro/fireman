# GA 事件

本專題送到 GA4 的所有事件：事件名稱、參數、觸發位置，以及新增事件的做法。
架構參考姊妹專案 udn-75（`app/utils/tracking-event.ts`、`app/plugins/ga-*.ts`）。

## 待確認

| 項目 | 現況 | 要改的地方 |
|---|---|---|
| `site` 參數值 | 暫填 `fireman`；udn-75 用事件表指定的 `udn75` | `app/utils/tracking-event.ts` 的 `GA_SITE` |
| `subscribe` 事件名稱 | 自訂；udn-75 的頁首是自製的，沒有訂閱鈕可以參考 | 同檔 `DATA_GA_EVENTS` 的 `'subscribe-top'` |
| GA4 加強型評估的外連點擊 | 未確認。若開著，GA 會自動送 `click`，和本頁的 `click_button` 重複計算 | GA 後台 |

## 載入的追蹤碼

`app/utils/tracking.ts` 由 `app.vue` 的 `useHead(useTracking())` 注入 `<head>`：

| 追蹤碼 | 用途 |
|---|---|
| GTM／gtag（`G-CQV5HGZQ93`） | GA4；`gtag('config')` 會自動送 `page_view` |
| comScore | 流量稽核 |
| Alexa certify | 流量稽核 |
| etu | udn 推薦引擎 |

量測 ID 與 livable-city、udn-75 共用（同一組數位新聞中心專題），不是誤植。

### 延後載入

四支外部腳本（`gtm.js`、`beacon.js`、`atrk.js`、`er.js`）都等 `window.load` 之後、瀏覽器閒置時才插入
（`deferUntilIdle`，`requestIdleCallback` 最多等 `TRACKING_IDLE_TIMEOUT_MS` 2 秒），不跟開場的 hydration、hero 動畫搶主執行緒。

- **不會漏事件**：`dataLayer`、`gtag()`、`_comscore`、`_qevents` 這些佇列仍在 `<head>` 同步建立，`gtm.start`、`gtag('config')` 也照常先推。
  延後期間 `sendGA()` 送的事件都排在 `dataLayer` 裡，`gtm.js` 載入後依序處理（`test/tracking.spec.ts`）。
- **代價**：`window.load` 之前就離開頁面的讀者，佇列來不及送出（`page_view` 也是）。跳出率極高的流量 GA 數字可能略少。
- 驗證：開 devtools 看 `dataLayer`，`gtm.js` 載入後會多出 `gtm.dom`、`gtm.load`，之前推的 `config`、`event` 都還在。

## 事件總覽

類型欄的意思：

- **通用**：事件名稱、參數都和專題內容無關，各 UDN 專題共用。
- **專題**：依本專題的內容與互動訂定。

| 事件 | 參數 | 類型 | 說明 |
|---|---|---|---|
| `page_view` | 無 | 通用 | gtag 載入時自動送 |
| `share_{facebook\|line\|twitter}` | `site` | 通用 | 頁首、頁尾的分享鈕 |
| `social_media_{facebook\|instagram\|youtube\|line}` | `site` | 通用 | 頁尾的 udn 社群連結 |
| `footer_{vip\|privacy\|service}` | `site` | 通用 | 頁尾的數位版、隱私政策、服務協議 |
| `logo` | `site` | 通用 | 頁首 udn logo |
| `subscribe` | `site` | 通用 | 頁首「訂閱數位版」 |
| `click_menu` | `term` | 專題 | 漢堡選單 |
| `click_button` | `area`、`term` | 專題 | 內文與按鈕的外連 |
| `click_map` | `area`、`term` | 專題 | 04 四縣市地圖 |
| `section_view` | `term` | 專題 | 段落曝光，同一次載入每個 term 只送一次 |

## 通用事件

全部由 `app/plugins/ga-delegate.client.ts` 在 document 上以 capture 階段委派 click 觸發。
這些連結是 common-components 產生的（或照它 markup 自製的 `AppFooterBar`），改不了 template，
但會輸出 `data-ga` 屬性。對照表在 `app/utils/tracking-event.ts` 的 `resolveLinkEvent`。

| 事件 | 比對依據 | 連結所在元件 |
|---|---|---|
| `share_facebook` | `data-ga="share-facebook-top"`、`"share-facebook-bottom"` | `NmdHeaderShare`、`NmdShare` |
| `share_line` | `data-ga="share-line-top"`、`"share-line-bottom"` | 同上 |
| `share_twitter` | `data-ga="share-twitter-top"`、`"share-twitter-bottom"` | 同上 |
| `social_media_facebook` | `data-ga="udn-facebook"` | `AppFooterBar` |
| `social_media_instagram` | `data-ga="udn-instagram"` | `AppFooterBar` |
| `social_media_youtube` | `data-ga="udn-youtube"` | `AppFooterBar` |
| `social_media_line` | `data-ga="udn-line"` | `AppFooterBar` |
| `logo` | `data-ga="udn-logo"` | `NmdHeader` |
| `subscribe` | `data-ga="subscribe-top"` | `NmdHeader` |
| `footer_vip` | `.nmd-footer__nav` 內、href 含 `vip.udn.com` | `AppFooterBar` |
| `footer_privacy` | `.nmd-footer__nav` 內、href 含 `udn_privacy` | `AppFooterBar` |
| `footer_service` | `.nmd-footer__nav` 內、href 含 `members/service` | `AppFooterBar` |

頁尾三條站台連結沒有 `data-ga`，只能比 href。比對**限定在 `.nmd-footer__nav` 之內**：
`vip.udn.com` 也出現在頁首訂閱鈕與 05 的訂閱支持按鈕上，不限定容器會混在一起。

升級 common-components 時，要確認上面這些 `data-ga` 值與 `.nmd-footer__nav` 結構沒有變。

## 點擊事件

各元件在 `@click` 直接呼叫 `tracking-event.ts` 的函式。

### `click_menu`

| term | 位置 |
|---|---|
| `no_trapped`、`violation`、`manpower` | `ui/AppMenuAnchor.vue`：章節錨點，term 由錨點 id 去掉 `-title` 轉成（`menuTerm`） |
| `lang_zh`、`lang_en` | `ui/AppMenuLangs.vue`：CH｜EN，切到哪個語系就送哪個（目前語系的連結不能點） |

### `click_button`

| area | term | 位置 |
|---|---|---|
| `button` | `subscribe_support` | `05.ending/Ending.vue`：結尾「訂閱支持」 |
| `inline` | `opinion_chang` | `02.no-trapped/NoTrapped.vue`：張賢龢段落的鳴人堂專欄連結 |
| `source` | `hk`、`jp`、`kr`、`us`、`sg` | `04.manpower/ManpowerChart.vue`：人力比較圖的資料來源（id 見 `utils/04.manpower/staffing.ts`；消防署、消促會沒有連結） |

### `click_map`

位置都在 `04.manpower/ManpowerMaps.vue`。term 是縣市：`pingtung`、`new_taipei`、`taoyuan`、`taichung`
（由 `utils/04.manpower/maps.ts` 的 `REGIONS` id 轉成 snake_case）。

| area | 觸發 | term |
|---|---|---|
| `arrow` | 左右箭頭 | 切換**後**的縣市 |
| `side` | 點旁邊半透明的地圖 | 切換**後**的縣市 |
| `town` | 點中間地圖的鄉鎮（彈出人數） | 目前的縣市 |

鄉鎮只記點擊、不記滑鼠滑過：滑過每移動一下就會觸發一次。

## `section_view`

同一次載入內，同一個 term 只送一次（`gaSectionViewOnce`）。換語系是整頁重新載入，會重新計算。
觸發方式分兩種：

- **進入視窗**：元素掛 `v-ga-view="term"`（`app/plugins/ga-section-view.ts`）。元素進到視窗下緣往上 25% 那條線就算看到；不用可見比例，因為很多段落比視窗高，比例永遠到不了。
- **捲動進度**：被 pin 的 canvas 舞台在跑道上一直在視窗內，「進入視窗」說明不了讀者看到哪裡，改看既有 ScrollTrigger 的進度，用 `useGaViewAt(progress, term, at)`（`app/composables/useGaViewAt.ts`）；`PaperStage` 以 `gaView` prop 提供同樣功能。

| 段落 | term | 觸發方式 | 位置 |
|---|---|---|---|
| 01 | `hero_title` | 捲動進度到 `HERO_TITLE_SCRUB[0]`（標題影片淡入完成） | `01.hero/Hero.vue` |
| 02 | `no_trapped_firechart` | 捲動進度 10% | `02.no-trapped/NoTrappedFireChart.vue` |
| 02 | `no_trapped` | 進入視窗：章節大標 | `02.no-trapped/NoTrapped.vue` |
| 02 | `no_trapped_taichung` | 進入視窗：台中案例 | 同上（`no_trapped_${case id}`） |
| 02 | `no_trapped_profile` | 進入視窗：受訪者卡 | 同上 |
| 02 | `no_trapped_priorities` | 進入視窗：3 項應變順序 | 同上 |
| 02 | `no_trapped_escape` | 捲動進度 5%：超哥故事 | `02.no-trapped/NoTrappedEscape.vue` |
| 02 | `no_trapped_gallery` | 進入視窗：美福倉儲照片 | `02.no-trapped/NoTrapped.vue` |
| 03 | `violation` | 進入視窗：章節大標 | `03.violation/Violation.vue` |
| 03 | `violation_pingtung`、`violation_taoyuan` | 進入視窗：兩則案例 | 同上（`violation_${case id}`） |
| 03 | `violation_firechart` | 捲動進度 10% | `03.violation/ViolationFireChart.vue` |
| 04 | `manpower` | 進入視窗：章節大標 | `04.manpower/Manpower.vue` |
| 04 | `manpower_pingtung` | 進入視窗：屏東分鏡 | 同上 |
| 04 | `manpower_illustration` | 進入視窗：插畫 | 同上 |
| 04 | `manpower_maps` | 進入視窗：四縣市地圖 | 同上 |
| 04 | `manpower_chart` | 進入視窗：人力比較圖 | 同上 |
| 05 | `ending_support` | 訂閱導購淡入（`finaleSupport` 變 true） | `05.ending/Ending.vue` |
| 頁尾 | `editor` | 進入視窗：製作團隊 `#editor` | `ui/AppFooter.vue` |

## 新增事件

1. **命名**：term 一律英文 snake_case；程式裡的 id 用 `toTerm()` 轉（`newTaipei` → `new_taipei`）。案例類段落用 `<section>_<case id>`。
2. **送出**：只從 `tracking-event.ts` 送。新事件在那裡加一個函式，不要在元件直接呼叫 `window.gtag`。
3. **觸發**：
   - 自己寫的連結、按鈕 → `@click` 呼叫事件函式。
   - common-components 的連結 → 在 `DATA_GA_EVENTS` 加一筆對照。
   - 一般流的段落 → `v-ga-view="'term'"`。
   - 被 pin 的舞台 → `useGaViewAt`，或 `PaperStage` 的 `gaView`。
4. **測試**：純函式（對照表、term 轉換、去重）寫在 `test/tracking-event.spec.ts`。
5. **文件**：更新本檔的表格。
6. **驗證**：上 staging 用 GA DebugView 確認收得到。本機的 gtag 會照常送出，但 dev 環境的流量會混進正式報表，驗證時要留意。
