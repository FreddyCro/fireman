# 圖片壓縮與載入優化（0.3.1）

設計師反映：hero 和「超哥」段落的圖，第一次進站都要載很久。
這份文件記錄量測、原因，以及 0.3.1 的做法。branch：`0.3.1`（從 0.3.0 `54d561f` 開出）。

## 結果

| 項目 | 改動前 | 改動後 |
| --- | --- | --- |
| 超哥 pc 下載量 | 16.1MB，**全部載完才開始畫** | 2.9MB，第一段 3 張到了就開始畫 |
| 超哥 pad | 10.9MB | 2.3MB |
| 超哥 mob | 8.6MB | 1.5MB |
| hero 靜態圖（webp） | 4.5MB，全部同時發請求 | 4.2MB，首屏先載、其餘依序載 |
| `public/img` | 135MB | 55MB（webp ＋ fallback 兩份都算） |

只算檔案大小，還沒在真實網路下量載入時間，見「驗證」。

## 原因

### 超哥（`no-trapped/escape/`，71 個檔、36MB）

- 圖檔是設計尺寸的 2 倍（cell 810 → 檔案 1620 寬），JPEG 存成 4:4:4 高品質，單張約 1.5MB；腳、火的 PNG 帶透明，單張約 1.2MB。
- **場景沒有標任何 `priority`**：`usePaperScene` 的規則是沒有 priority 就「全部載完才開始畫」，所以 pc 要等 16MB 全部下載、解碼完畫面才出現。這是「第一次要等很久」的主因。

### hero（`hero/`）

- 11 張 webp（1080×1920，三載具共用）4.5MB，加上 `3-6.mp4`（36 格全 keyframe，給 scrub 用）5.2MB、標題與 C4 影片約 1～2MB。
- 首屏 `1-1` 有 preload 和 priority，但其餘十幾個素材同時發請求，跟首屏和讀者馬上會捲到的 1-2、1-3 搶頻寬。

## 做法

### 1. 壓縮：`scripts/assets/optimize.mjs`（`pnpm assets:optimize`）

用 `sharp`（devDependency）。

- **原始檔放 `assets-src/img/`**：目錄結構同 `public/img/`，不會被部署，之後要重壓從這裡來。
- **收件**：`public/img` 裡沒有對應 webp 的 jpg／png，視為 `normalize.mjs` 剛搬進來的新交件，自動移到 `assets-src/`。
- **每張圖輸出兩份到 `public/img/`**：
  - `<name>.webp`：q90、`alphaQuality: 100`、`effort: 6`、`smartSubsample`（橘紅火焰邊緣不糊）。
  - fallback：jpg 原檔 → mozjpeg q90；png 原檔 → 縮尺寸後無損 png；webp 原檔（hero）→ 有透明出 png，沒有出 jpg。
  - 重壓沒變小又沒縮圖時，照原檔複製（避免越壓越大，例如 hero `3-6`）。
- **縮圖**：寬度上限 2000；張博士照片 800（顯示最寬 362）、美福照片 1000（顯示最寬 402）。

**畫質決定（2026-12-08）**：

| 設定 | 結果 | 採用 |
| --- | --- | --- |
| lossless | 和原檔差不多大（超哥 1574KB → 1482KB），沒有改善 | ✗ |
| q100 | webp 合計 33MB，比 q82 的 jpg（19MB）還大；hero 完全沒變小 | ✗ |
| **q90** | 肉眼和原圖分不出來；webp 合計 20MB（-75%） | ✓ |

fallback 的 jpg 也用 q90，讓舊裝置看到的畫質和 webp 一致。

hero 的原檔本來就是有損 webp，q90 重壓會再損失一點（多數小 3～10%，`3-6` 照原檔）。要改善 hero 的檔案大小，需要設計師提供無損原檔。

### 2. fallback（參考 udn-75 的 `UPic`）

**程式裡一律寫 fallback 的檔名（`.jpg`／`.png`）**，webp 路徑由 `app/utils/webp.ts` 的 `webpOf()` 推（`/img/**/x.jpg` → `x.webp`）。依載法分三種：

| 載法 | 用在哪 | 做法 |
| --- | --- | --- |
| `<img>` | 案件剪報與照片、美福、張博士 | `ui/UImg.vue`：`<picture>`＋webp `<source>`，瀏覽器自己挑；`<picture>` 是 `display: contents`，不影響原本版面 |
| 有裝置版本的圖 | 8 人小分隊插畫 | `UPic` 原本就會加 webp `<source>`，打開 `webp` |
| 結尾拼貼 | `05.ending/Ending.vue` | 已經是 `<picture>`（hero 圖要拿 `<img>` 做 GSAP），手寫 webp `<source>` |
| canvas | hero、超哥（`usePaperScene`） | 載圖前 `await supportsWebp()`：解碼一張 1×1、有損＋透明的 webp 測試圖。支援就換 `.webp`，否則用原格式 |

偵測用解碼、不用 `canvas.toDataURL('image/webp')`：Safari 能解但不能編 webp，會誤判成不支援。
hero 首屏的 `<link rel="preload">` 只 preload webp（帶 `type="image/webp"`，不支援的瀏覽器會跳過）。

`test/webp-assets.spec.ts` 檢查 `public/img` 每張 jpg／png 都有 webp、每張 webp 都有 fallback。

### 3. 載入順序（`usePaperScene`）

1. 先只載 priority 素材，讓首屏獨占頻寬，載完就開始畫（`fetchPriority = 'high'`）。
2. priority 載完後，其餘素材照場景設定的順序（≈ 時間軸）、最多同時 4 個（`MAX_PARALLEL`）依序載，讀者最先捲到的先到。
3. 排隊中的素材一開始就列進 `pending`：場景靠它判斷「還在載」，不然影片序列會把還沒輪到的當成載入失敗跳過。

超哥第一段「火燒」（3 張）標成 `priority`（`utils/02.no-trapped/escape.ts`）。hero 原本就有 `1-1`。

### 4. 清掉沒用到的素材

- 刪除 `scrapbook/`（46MB，含 23MB、14MB 兩支影片），程式完全沒引用（`.scss`、`nuxt.config.ts` 裡的 scrapbook 是指版面，不是這個資料夾）。
- 以下也沒被程式引用，但這次沒刪，照樣轉檔：`manpower/pic04xx`、`manpower/map-*.jpg`、`ending/fire.png`、`ending/fire0101.jpg`、`no-trapped/pic0103.jpg`、`no-trapped/pic0201.jpg`、`violation/pic0205_en_mob.jpg`。要刪的話逐一確認。

### 沒做的

- **`3-6.mp4` 不重壓**：已約等於 CRF 20（CRF 16／18／20 實測 6.6／5.8／5.3MB），要明顯變小得降到 CRF 26（3.6MB），畫質會變差。它排在載入順序後面，不跟首屏搶頻寬。
- **超哥的 `LAZY_MARGIN`（150%）沒放寬**：第一段改成 3 張就開始畫後，先量再決定。

## 驗證

已做：

- `pnpm test`：21 個檔、653 項全過（含新的 `webp-assets.spec.ts`）。
- `pnpm generate` 成功；輸出 56MB，`assets-src/` 沒有被部署，首頁 HTML 有 42 個 webp `<source>`。

還要做：

1. **瀏覽器實測**：staging 網址、Chrome DevTools 開 Fast 4G、停用快取，前後各量一次：
   - hero 首屏出現的時間
   - 超哥第一格出現的時間（從捲到引言算起）
   - 整頁傳輸量
2. **畫質**：給設計師看 hero、超哥、透明圖的邊緣。
3. **fallback**：設計師的舊裝置；桌機可用 DevTools 的 Rendering →「Disable WebP image format」模擬。
4. **裝置**：iOS Safari（webp＋canvas、`createImageBitmap`）、Android Chrome、桌機 Chrome／Safari。

## 交新圖的流程

1. `node scripts/assets/normalize.mjs <交件目錄> --apply`：照命名規則搬進 `public/img`。
2. `pnpm assets:optimize`：jpg／png 收進 `assets-src/`，輸出 webp＋fallback。
3. 程式裡照樣寫 `.jpg`／`.png` 路徑；`<img>` 用 `UImg`。
