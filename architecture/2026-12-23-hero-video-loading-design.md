# Hero 影片載入保護、canvas 重畫與記憶體（效能修正第 1、5 項）

背景：設計師回報 Safari「火焰海浪火球、標題動畫消失」「小火球在名單滾動時消失」「一進畫面全黑」。
模擬「4-x、標題影片永遠拿不到資料」可重現：舊版 `loadVideo` 只等 `loadeddata`、沒有上限，Loading 停在 86% 等 20 秒保險絲，名單段、標題段 canvas 全黑。

iOS 拿不到影片資料的可能原因：低耗電模式擋自動播放（muted 也擋）→ `play()` 被拒 → iOS 不抓資料 → `loadeddata` 永遠不來；
Safari 網站設定「永不自動播放」；影片不在 DOM（WebKit 對看不見的靜音影片會暫停）；伺服器不支援 Range。

程式：引擎 `app/utils/paper-scroll/`（`assets.ts`、`video.ts`、`scene.ts`、`viewport.ts`）、`app/composables/usePaperScene.ts`，
hero 設定 `app/utils/01.hero/scene.ts`，標題替代文字 `app/components/01.hero/Hero.vue`。

## 1. 影片載入保護

| 項目 | 做法 | 設定 |
|---|---|---|
| 等第一格有上限 | `waitVideoReady`：`loadeddata`、`canplay` 且 `readyState ≥ 2` 才算；`loadedmetadata` 不算（iOS 第一格還沒解碼，drawImage 是黑的）。逾時、錯誤都 resolve，影片照樣交給場景、在背景繼續載 | `VIDEO_READY_TIMEOUT_MS` 3500 |
| 沒有第一格時畫 poster | `SpriteConfig.poster { src, rect }`：影片 `readyState < 2`（載入中、逾時、被擋、暫時釋放）就畫這張圖，影片到了下一幀自動改畫影片 | hero 4-x：`C4_POSTER`、`C4_POSTER_RECT` |
| 標題沒到 | 沒有 poster 的影片畫不出來時，`PaperScene.missingVideos()` 列出它；hero 的標題改顯示文字（h1 加 `sec-hero__title--fallback`），粉末化區間跟著捲動淡出。**還在載（`pending`）的不算**，只有逾時、錯誤後還沒有第一格才算（1223 修正：Pad 快捲到標題時影片還在下載，就跳出文字） | `Hero.vue titleFallback` |
| seek 中仍算有畫面 | `videoDrawable`：已經有過畫面（readyState ≥ 2）的影片 seek 中 readyState 會暫時掉到 1，但元素留著上一格，照樣畫。`suspendVideo` 丟掉緩衝時清掉這個記號（1223 修正：標題 scrub 每次 seek 都被當成沒畫面，Pad 上一直跳出文字標題；4-x、3-6v 也會在 seek 時閃 poster／靜態圖） | `video.ts hadFrame` |
| 3-6v | 不加 poster：下面本來就墊著 3-6 靜態圖（`hideAt: V1`） | — |
| Loading 不等影片 | Loading 只等 `priority`／`gate` 的圖（hero：1-1～1-3），影片與後面的插畫都在背景載 | `loadingGate`、`SpriteConfig.gate` |
| 影片掛進 DOM | 固定在左上角、1×1px、`opacity: 0.01` 的容器（不能 `display:none`／`visibility:hidden`／不在 DOM，WebKit 會當看不見） | `assets.ts videoHost` |
| 手勢解鎖 | 還沒成功播過的影片，在第一次 `touchend`／`pointerup`／`keydown` 裡 play 一次（場景不要它播的立刻停；play 呼叫本身就完成解鎖） | `assets.ts unlockOnGesture` |
| play() 被拒不每幀重試 | loop 影片每幀都想 play；被拒後 1 秒內不再試 | `video.ts tryPlay`、`PLAY_RETRY_MS` |
| 晚到的 play 不打斷場景 | `primeVideo` 先播一下讓 iOS 解碼第一格，播起來時場景沒要它播才停（`wantsPlay`：序列 play、loop 看得到時為真） | `video.ts primeVideo`、`setPlayIntent` |

逾時後序列怎麼走：影片已經不在 `pending`，序列用原本的時間保險（`videoEnded`：片長不明時 5 秒＋1 秒，4-3 用 `endAt`），
或捲過 push 終點就往下走，不會卡住；這段期間畫 poster。

### poster 的取捨（待設計師出圖）

沒有 4-x 專用的靜態格，先借導購的 `ending/fire-loop.jpg`：同一支火球動畫在 loop 起點（1.29 秒，就是 4-2 第一格）的畫面，黑底。
`C4_POSTER_RECT` 是它在各載具 4-2 影片格子裡的位置：對齊兩邊火球亮部（亮度 > 60）外框的中心與大小，比例 mob 1.144、pad 1.004、pc 0.922 倍（寬高差 < 0.1%）。
4-1（火星冒出）、4-3（熄滅）的畫面和它不同，沒到時三段都顯示同一顆成形的火球。

標題沒有任何現成的靜態圖，先用文字（Noto Sans TC 粗體，橫排置中），和影片的直書書法字不同。

要請設計師出的圖（都是黑底、和影片同尺寸，可直接取影片的格）：

- 4-1、4-2、4-3 各載具（pc 1920×1080、pad 1024×1366、mob 1080×1920）的代表格，例如 4-1 最後一格、4-2 第一格、4-3 第一格
- 標題 4 張：`title_pc`、`title_pad`、`title_en_pc`、`title_en_pad` 的第一格（完整的字）

拿到後放 `public/img/hero/`（跑 `scripts/assets/optimize.mjs` 出 webp），4-x 的 `poster.rect` 改成 `[0, 0, 1, 1]`；標題加 `poster` 後 `Hero.vue` 的文字替代就不會出現。

## 5. canvas 重畫與記憶體

### needsDraw 比對畫面狀態

舊版簽章包含原始進度，只要捲動就整張重畫（停格段也是），看不到的元素在變也會重畫。改成比對「畫出來的樣子」：
舞台尺寸、背景色，以及每個看得到（透明度 > 0.001 且有東西可畫）的元素的素材／poster、格數、交叉淡化、量化後的位置縮放角度透明度、clip 矩形、影片影格。
量化：x、y、scale 到 1/10000（設計畫布 1080 寬約 0.1px）、透明度 1/255、角度 0.01°（`quantize`）。

播放中的影片用 `requestVideoFrameCallback` 的 `presentedFrames` 判斷有沒有換格（24fps 影片在 60Hz 約 2.5 幀才換一格）；
不支援、或播放中超過 250ms 沒回呼（瀏覽器沒在呈現這支影片）時退回 currentTime（`RVFC_STALE_MS`）。暫停時（scrub、停格）一律用 currentTime ＋ seeking。

量測（Chrome、375×667 同源 iframe、dev server）：

| 情境 | 改前 | 改後 |
|---|---|---|
| 靜止不捲（任何位置） | 0 次重畫／秒 | 0 |
| 4-2 loop 播放中 | 60 次重畫／秒（60 次 drawImage） | 24 |
| 捲動 0 → 600vh（1500px/s） | 166 次重畫、270 次 drawImage | 108、205 |
| 捲動 1-1 停格＋1-2 淡入（0 → 60vh，300px/s） | 86、127 | 39、78 |
| 捲動全黑段（790 → 925vh） | 95 次重畫 | 0 |
| 捲動標題停格段（1440 → 1540vh） | 86、85 | 24、23 |

### 低階裝置 canvas dpr 1.5

`navigator.deviceMemory ≤ 4` 或 `hardwareConcurrency ≤ 4` 時舞台 canvas 的 dpr 上限 1.5（其他維持 2），像素數約少 44%（`viewport.ts canvasDpr`）。
只影響 canvas；`ViewportInfo.dpr`（版面判斷）照實際。Safari 沒有 `deviceMemory`，只看核心數。

### 離開 hero 後釋放影片

離跑道超過 2 個畫面（`VIDEO_SUSPEND_SCREENS`）就 `suspendVideos`：pause、拿掉 src、`load()` 丟掉緩衝；回到 2 個畫面內 `resumeVideos` 載回，載到之前畫 poster／墊底的靜態圖／文字標題。
用 ScrollTrigger 判斷距離，不用 IntersectionObserver：IO 的 `rootMargin` 在 iframe 裡會被 iframe 邊界裁掉。

正式站影片的回應是 `Cache-Control: no-store`：載回會重新下載（標題 585KB、4-x 約 0.2～1MB），所以提前 2 個畫面。

### 插畫的 ImageBitmap 不釋放（取捨）

hero 插畫常駐約 52MB（手機）／92MB（iPad）。評估過離開時 `close()`、回來再載，決定不做：
一張 2000×1125 的圖重新抓＋解碼＋轉 ImageBitmap，桌機（22 核）實測 45～60ms，手機估計 3～5 倍；C1～C3 共 11 張。
讀者從選單、回頂端按鈕跳回 hero 時會直接落在任何位置，那一段的圖還沒解碼完就是黑畫面，正好是設計師回報過的「一進畫面全黑」。
影片釋放（每支一個解碼器＋緩衝）收益比較大、回來時有 poster 墊著，所以只釋放影片。

## 待確認

- 實機：iOS 低耗電模式、Safari「永不自動播放」下，第一次觸控（捲動的 touchend）能不能解鎖；1×1px、`opacity: 0.01` 的影片 WebKit 會不會當成看不見而暫停。
- 實機：iOS／iPadOS Safari 的 `hardwareConcurrency` 回報幾核（≤ 4 就會套 dpr 1.5）。
- Pad 3-6v（1920×1080、6.9MB、seek 最慢 57ms）建議另出 1280 寬版（尚未轉檔）。
