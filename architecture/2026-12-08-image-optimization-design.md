# 圖片壓縮與載入優化（0.3.1）

設計師反映：hero 和「超哥」段落的圖，第一次進站都要載很久。
這份文件記錄量測、原因，以及 0.3.1 的做法。branch：`0.3.1`（從 0.3.0 `54d561f` 開出）。

## 結果

| 項目 | 改動前 | 0.3.1 壓縮後 | 1209 換圖後 | 12/10 調整後 |
| --- | --- | --- | --- | --- |
| 超哥 pc 下載量（webp） | 16.1MB，**全部載完才開始畫** | 2.9MB，第一段 3 張到了就開始畫 | 5.0MB | 3.8MB |
| 超哥 pad | 10.9MB | 2.3MB | 4.5MB | 3.2MB |
| 超哥 mob | 8.6MB | 1.5MB | 2.3MB | 1.8MB |
| hero 靜態圖（webp） | 4.5MB，全部同時發請求 | 4.2MB，首屏先載、其餘依序載 | 3.3MB | pc／pad 2.2MB、mob 1.2MB |
| hero `3-6.mp4` | 5.3MB | 5.3MB | 6.9MB，跟其他素材一起排隊 | 6.9MB，捲到 575vh 才開始載 |
| `public/img` | 135MB | 55MB（webp ＋ fallback 兩份都算） | 59MB | 52MB |

1209 換圖讓超哥的逃跑 6-1～6-3 變成滿版、多了腳踩水的暗角框，hero 2-2、3-1～3-6 換成 16:9 橫式，下載量回升；
12/10 依 code review 調整，見「12/10 調整」。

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
- **收件**：`public/img` 裡沒有對應 webp 的 jpg／png，視為 `normalize.mjs` 剛搬進來的新交件，自動移到 `assets-src/`（12/10 起也認得直接覆蓋的舊圖，見「12/10 調整」）。
- **每張圖輸出兩份到 `public/img/`**：
  - `<name>.webp`：q90、`alphaQuality: 100`、`effort: 6`、`smartSubsample`（橘紅火焰邊緣不糊）；12/10 起比 fallback 大就降畫質重壓。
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

- **`3-6.mp4` 不重壓**：已約等於 CRF 20（CRF 16／18／20 實測 6.6／5.8／5.3MB），要明顯變小得降到 CRF 26（3.6MB），畫質會變差。它排在載入順序後面，不跟首屏搶頻寬。（1209 換成 6.9MB 的新版，12/10 改成捲近才載，見「12/10 調整」）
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

## 12/10 調整（code review）

- **webp 不比 fallback 小就降畫質重壓**：這批插畫顆粒多，webp q90 常比 jpg q90 大（hero 3-1：584KB 對 421KB），共 80 多張、約多 2.3MB。
  現在從 q90 開始、每次降 5 直到比 fallback 小（最低 q75）；還是比較大（純色文字圖）就出無損 webp。`test/webp-assets.spec.ts` 檢查每張 webp 都不比 fallback 大。
- **alphaQuality 維持 100**：實測 90 反而比 100 大一點，80 才變小但柔邊會出色階。只有腳踩水的暗角框（整片雜訊顆粒的透明度）用 60，pc 390KB → 130KB，並排看顆粒幾乎一樣。
- **超哥逃跑 6-1～6-3 從 q80 起壓**（q75 顆粒開始糊）：pc／pad／mob 三張合計少約 220／300／125KB。
- **hero 橫式圖在直式 mob 舞台改載裁切版**：直式手機高度頂滿、只看得到中間約 26%。`optimize.mjs` 的 `DERIVED` 從同一張原始檔置中裁成剛好 3:4 的 `<name>_mob`（843×1124；845×1126 差一點的比例會讓引擎取用的來源高度超出檔案、底部少畫一條縫），七張 1.8MB → 0.8MB。
  只在 mob 且舞台寬/高 ≤ 3:4 時用（`heroMobCrop()`）：mob 只看寬度，橫拿的手機（例 667×375）也算 mob，這時用裁切版會整個放大，所以載整張。
  `test/hero-mob-crop.spec.ts` 驗證：判斷規則、各種舞台下兩種設定看到的範圍相同（幾何）、實際檔案逐像素比對（jpg 與 webp，含剛好 3:4 的邊界）、引擎取用的來源範圍不超出檔案。故意改錯裁切比例或換錯檔，測試都會失敗。
- **`3-6.mp4` 延後載入**：新的 firewave 6.9MB（還沒重壓，見下）。`SpriteConfig.loadFrom` 讓它捲到 575vh（3-6v 出現前 700vh）才開始載，不進依序佇列、不跟前面的幻燈片和 C4 影片搶頻寬。
- **收件改看內容**：`assets-src/optimize-manifest.json` 記每個輸出的指紋（原始檔與輸出的 sha1）。要不要重轉看指紋、不看 mtime；直接覆蓋 `public/img` 裡的舊圖會被認出來當成新交件（同名但副檔名不同的舊原始檔一併移除）。webp 被刪掉、但 fallback 還是上次的輸出時只重轉，不收件（否則會拿壓過的圖蓋掉原始檔）。底線開頭的資料夾（`_review/`）跳過。
- **滿版元素的交叉淡化不經過暫存 canvas**：`cover` 元素的來源規定不透明，直接畫 A 再以 mix 疊 B；原本每幀要合成一張整個舞台裝置像素大小的暫存 canvas。
- **清掉沒用到的素材**（約 5.5MB）：`manpower/pic04xx`、`manpower/map-*`、`ending/fire`、`ending/fire0101`、`violation/pic0205_en_mob`、`violation/pic0206a/b.svg`、`hero/pic0101a～c.svg`、`no-trapped/diagram.svg`，以及 PC 改用 PNG 後沒人用的 `number*_pc.svg`。點陣圖原始檔移到 `assets-src/img/_unused/`（optimize 不轉）。

還沒做：

- **`3-6.mp4` 重壓**：樣片在 `temp/3-6-samples/`（ffmpeg 用 `Downloads/ffmpeg-master-latest-win64-gpl-shared`，不在 PATH；原始交件檔已不在，從現有的 CRF 24 版重壓）。
  建議 pc／pad 用 1080 CRF 26（5.6MB，SSIM 0.985）、mob 用置中裁切 832×1080 CRF 26（2.45MB）；CRF 28 顆粒變平、720p 放大後顆粒變粗，不採用。待設計確認。
- **超哥 `LAZY_MARGIN`**：逃跑段在跑道 1700vh 之後，第一段 3 張到了就開始畫，暫時不放寬。

## 交新圖的流程

1. `node scripts/assets/normalize.mjs <交件目錄> --apply`：照命名規則搬進 `public/img`。
2. `pnpm assets:optimize`：jpg／png 收進 `assets-src/`，輸出 webp＋fallback。
3. 程式裡照樣寫 `.jpg`／`.png` 路徑；`<img>` 用 `UImg`。
