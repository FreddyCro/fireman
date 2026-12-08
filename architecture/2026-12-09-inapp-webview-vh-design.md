# App 內建瀏覽器（LINE 等 WebView）的 vh 跳動：固定高度單位設計

## 問題

在 LINE 內建瀏覽器閱讀時，工具列出現、消失，畫面會大幅跳動（使用者回報，2026-12-09）。

[viewport-height.md](archive/viewport-height.md) 的整套做法假設「網址列伸縮時 `vh` 不變」。這在 iOS Safari、Android Chrome 成立，
但 App 內建瀏覽器是一個 WebView，App 收合工具列時是直接改 WebView 的高度：`vh`、`lvh`、`svh`、`dvh` 一起變。

本頁的跑道、段落接續、間距都寫成 vh 的倍數（全頁約 9000vh），視窗每變 1px，頁面總高就變約 90px：

- 讀者目前位置以上的內容一起變長 → 畫面跳一大段。
- 跑道內的動畫依「捲到第幾 vh」決定畫面 → scrollY 不變、vh 變了，動畫也跳格。

## 重製（2026-12-09，桌機 Chrome）

同源頁面放 390px 寬的 iframe 載入首頁，iframe 高度 664 → 720（+56px，約一條工具列；iframe 內的 vh 就是 iframe 高度，等同 App 改 WebView 高度）。

| | 沒有 scroll anchoring（接近 iOS WebKit） | 有 scroll anchoring（Chromium／Android） |
|---|---|---|
| 頁面總高 | 78,952 → 83,992（+5,040px） | 同左 |
| hero | 時間軸 1189vh → 1097vh，動畫倒退約 92vh | 同左 |
| no-trapped／violation／manpower | 內容跳 1,283／3,429／4,043px | 跳 1,283／201／616px |

根因驗證：把 16 條跑道、9 個大的垂直 margin 改成當下的 px 後，四個位置跳動都是 0，頁面總高只多 28px（其餘幾處流內的 vh，修正時一併涵蓋）。

尚未在 LINE 真機上量過「工具列收合時 WebView 高度真的會變」，是從現象推論；見〈真機驗證〉。

## 修正後（2026-12-09，同一套重製方式）

iframe 是桌機（非觸控），plugin 會照桌機規則跟著更新，所以用 `:root{--stable-vh:6.64px !important; --stable-svh:6.64px !important}` 鎖住，模擬觸控裝置「只有高度變不更新」。（iframe 裡 svh＝lvh，兩個值相同。）

- 載入後 plugin 寫入 `--stable-vh`、`--stable-svh` 都是 `6.64px`（＝當下 lvh/100、svh/100），頁面總高 78,952，與修正前相同：第一次寫入沒有版面位移。
- 664 → 720，有無 scroll anchoring 各 4 個位置（hero、no-trapped、violation、manpower）：**頁面總高差 0、section 位移 0px、scrollY 不變**。
- 不鎖定時，桌機改高度 `--stable-vh` 跟著更新（760 → `7.6px`、664 → `6.64px`）。自動化分頁裡 iframe 的 resize 事件偶爾延遲送出，數值要等事件到了才會變。
- 720px 下目視檢查 02 大標、04 服務比圖表／小分隊插畫／屏東地圖、05 拼貼、hero，構圖正常。

## 和紐時做法的關係

紐時的捲動距離用 JS 量的 px，觸控裝置上只有高度變的 resize 忽略 —— 等於「量一次、只有寬度變才重量」，在 WebView 裡一樣穩定。
本專案 JS 這邊照做了（`needsRelayout()`、`ignoreMobileResize`），但跑道長度寫在 CSS 的 vh 裡，瀏覽器自己重算，完全繞過忽略的邏輯。
這次把 CSS 的跑道長度也改成同一個規則。

## 設計

### 固定高度單位 `--stable-vh`、`--stable-svh`

- client plugin `app/plugins/stable-vh.client.ts` 量 `100lvh`（`measureLvh()`）與 `100svh`（`measureSvh()`），把各自的「1/100」寫進 `<html>` 的 `--stable-vh`、`--stable-svh`（px）。
- 更新時機沿用 `watchViewport()` / `needsRelayout()`：**觸控裝置只有寬度或 DPR 變才更新**（轉向）；桌機任何 resize 都更新。值有變才 `ScrollTrigger.refresh()`。
- SCSS function `stable-vh($n)` → `calc(#{$n} * var(--stable-vh, 1vh))`、`stable-svh($n)` → `calc(#{$n} * var(--stable-svh, 1svh))`，放 `mixins.scss`（已全域注入）。
- **基準要對**：原本寫 `vh` 的改 `stable-vh`（lvh 基準），原本寫 `svh` 的改 `stable-svh`（svh 基準）。iOS Safari、Android Chrome 上 lvh 比 svh 多一條工具列高（約 56～100px），換錯基準會從一開頁就讓段落接續重疊、小螢幕上舞台內容超出（2026-12-09 審查發現，已修）。
- JS 執行前退回原生單位。plugin 量到的值就是當下的 lvh、svh，所以第一次寫入不會改變版面。
- Safari、Chrome 的 lvh、svh 本來就不隨網址列變，固定單位與原生值相同（直到轉向才一起更新），行為與修正前相同；只有 WebView 裡會有差別。

### 哪些用固定單位，哪些維持原生 vh

規則：**除了 sticky 舞台的滿版高度與 sticky 的 `top`，其他 vh 一律用固定單位（`stable-vh()`／`stable-svh()`，依原本的基準）。**

| 維持原生 | 原因 |
|---|---|
| 舞台 `height: 100vh; height: 100svh/100lvh;` | 在固定長度的跑道裡，長高不改頁面總高；工具列收起後補滿畫面 |
| sticky 的 `top`（`CaseStory`、`Ending` 拼貼） | 定位用，不改頁面總高，要對齊實際畫面中線 |

| 改用 | 項目 |
|---|---|
| `stable-vh()` | 原本 vh：PaperStage、PinText、BlurTitle（pin）、02／03 FireChart 的跑道；04 三段跑道「每段」的長度 |
| `stable-svh()` | 原本 svh：段落接續的負 margin、04 三段跑道的「一屏舞台」項、`Ending` 的 `--run` 與 `margin-bottom`、大標與插畫的高度上限、`ManpowerChart` 盒高、屏東地圖寬度 |

舞台裡的元素一起固定也無妨（只是在舞台內置中），規則因此保持單純。

JS 裡的 `innerHeight`（`CaseStory` 中線、`AppMenuAnchor` 跑道減舞台、`Ending` 的 end、FireChart 縮放）算的是舞台與畫面，維持原樣。

### 接受的誤差

- 只在 WebView 裡：段落接續的負 margin 是 `stable-svh(-100)`（載入時的高度）、舞台是 `100svh`（跟著變）：工具列收起後兩者差一條工具列高（約 50px），下一段淡入時間點偏約 50px 的捲動距離，肉眼看不出。Safari、Chrome 兩者相同，沒有這個誤差。
- ScrollTrigger 的 end（跑道 − 舞台）同樣差一條工具列高。
- hero canvas 在觸控裝置上只有高度變時不重設（避免閃白），工具列收起後底部多一條黑邊；規格上底部本來就只放可被裁掉的背景延伸。

### 防止回歸

測試掃 `app/` 的 `.scss`、`.vue`：vh 系列單位只准出現在上表「維持原生」的兩種寫法。

### 真機驗證

`?vhdebug` 顯示即時數值面板（innerHeight、clientHeight、visualViewport、量到的 lvh／svh、`--stable-vh`、`--stable-svh`、頁面總高），部署 staging 後在 LINE（iOS、Android）上確認：

1. 工具列收合時 lvh／svh 是否真的跟著變（驗證推論）。
2. `--stable-vh`、`--stable-svh` 與頁面總高不變、閱讀不跳。
3. iOS Safari、Android Chrome 行為不變：`--stable-svh` 等於 svh、`--stable-vh` 等於 lvh；段落接續（02、03 的大標 → 導言 → 引言）不重疊；iPhone SE 這類小螢幕上屏東地圖、服務比圖表盒不超出舞台。
4. 轉向時兩個值都更新、構圖正確。

## 不採用

- **分享連結加 LINE 的 `openExternalBrowser=1`**：只對我們自己的分享鈕有效，轉貼的連結照樣跳；FB、IG 內建瀏覽器也會有同樣問題。
- **偵測 LINE UA 再處理**：固定單位對所有 WebView 都成立，不需要分流。
- **全部改 `svh`**：WebView 高度改變時 svh 一樣會變。
