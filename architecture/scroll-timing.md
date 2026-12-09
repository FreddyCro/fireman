# 捲動觸發時間點盤點

目標：讓整頁的捲動手感一致。同一類動態（原地淡入、停留、換段）用同樣的捲動距離，讀者滑同樣的距離就有同樣的回饋。

做法分三步：

1. 盤點以 vh、px、% 觸發的事件（本文件），自動播放的（loop 影片、序列觸發後原速播放的 4-1～4-3、7-1 ↔ 7-2 循環）不列。
2. 把可調的長度抽成設定：`app/utils/scroll-timing.ts` 的 `SCROLL_TIMING`（已完成，數值與抽出前相同，`test/scroll-timing.spec.ts` 鎖住）。
3. 逐步調整設定，每次調一類、體驗有變好就收，不求一次到位。

單位：**vh＝捲動距離**（`stable-vh`）。舞台是 sticky 的段落，捲動距離＝跑道 − 一個畫面。

## 1. 盤點

### A. pin 段落：原地淡入 → 停留 → 原地淡出

| 段落 | 元件 | 跑道 | 淡入 | 停留 | 淡出 | 模糊全清 | 設定 |
|---|---|---|---|---|---|---|---|
| 02 引言、接續文字 ×2、03 接續文字 | `ui/PinText` | 220 | 24 | 72 | 24 | — | `pinText` |
| 02 超哥引言（blur） | `ui/PinText` blur | 220 | 24 | 72 | 24 | 54 | `pinText` |
| 02、03、04 章節大標 | `ui/BlurTitle` pin | 240 | 28 | 84 | 28 | 63 | `pinTitle` |
| Hero「然而最後…」 | `01.hero/scene.ts` `HERO_TEXT.lastWords` | — | 25 | 50 | 25 | — | 場景時間軸 |
| Hero 標題影片 | `HERO_TEXT.title` | — | 20 | （綁捲動播完 155） | — | — | 場景時間軸 |
| 02 火災圖表進場／退場 | `02.no-trapped/fireChart.ts` enter／exit | — | 28 | — | 28 | — | 權重 0.4 × `fireChartUnitVh` |
| 05 結尾導購 | `05.ending/collage.ts` `FINALE` | — | 50（in） | 60（hold） | 60（out） | — | `FINALE`（after 40） |

接續的 pin 段落（`__chain`）用 `margin-top: stable-svh(-100)` 往上疊一個舞台高，前一段淡出完、下一段立刻淡入。

### B. 場景時間軸（canvas 幻燈片＋字幕，以 vh 寫死在場景設定）

| 段落 | 檔案 | 跑道 | 圖片交叉淡化 | 字幕淡入／淡出 | 綁捲動播放 |
|---|---|---|---|---|---|
| 01 Hero | `utils/01.hero/scene.ts` | 2290 | 59.5（1-2、1-3）、68（其餘） | 25／25、標題 20 | 3-6v 火焰 150；向上滾動字 296～329 |
| 02 超哥故事 | `utils/02.no-trapped/escape.ts` | 2520 | 段落 60、淡到黑／白 40、逐格 24 | 30／30（火燒 40／30、逃跑 30／28、大火 30／60） | 腳 160、走廊 160、門 300、逃跑 300 |

已經是「捲到第幾 vh」的設定，不另外抽；字幕淡入淡出長度不一致的地方列在下面的觀察。

### C. 分段跑道：捲到第幾段就切換

| 段落 | 檔案 | 每段 | 段數 | 切換後 | 設定 |
|---|---|---|---|---|---|
| 02 火災圖表 | `utils/02.no-trapped/fireChart.ts` `PHASES` | 權重 × 70 | 停留 42、35；動態 28～168 | 綁捲動 | `fireChartUnitVh` |
| 03 火災圖表 | `utils/03.violation/fireChart.ts` `PHASES` | 權重 × 70 | 同上，無進退場淡化 | 綁捲動 | `fireChartUnitVh` |
| 04 屏東地圖 | `ManpowerPingtung` | 100 | 5 | **時間動畫** 1.2 秒 | `manpower.pingtungStepVh` |
| 04 小分隊插畫 | `ManpowerIllustration`、`illustration.ts` | 80（放大段 120） | 8 | **時間動畫** 鏡頭 1.2 秒、淡化 0.6 秒 | `manpower.squadStepVh` |
| 04 人力長條圖 | `ManpowerChart`、`chartDots.ts` | 80（前 55％＝44 移動、36 停留） | 4（第 1 段不動） | 綁捲動 | `manpower.chartStepVh`、`chartMoveRatio` |

### D. 觸發線、可見比例

| 段落 | 觸發方式 | 值 | 設定 |
|---|---|---|---|
| 案例區素材放大（active）、steps 換圖 | 跨過視窗高的線 | 50％ | `focusLine` |
| 案例區退場淡出 | 最後一張過線後再捲 | 50vh（＝線的位置） | `focusLine` |
| 05 結尾拼貼照片淡入 | 上緣過線 | 50％ | `focusLine` |
| 案例區左欄文字、殉職人數淡入 | 可見比例（時間 transition） | 0.3 | `reveal.caseText` |
| 02 消防員最在意的事淡入 | 可見比例（時間 transition 0.3s） | 0.5 | `reveal.priorities` |
| 05 結尾大圖縮小定位 | ScrollTrigger | `top top` → `bottom 25%` | 未抽（版面計算） |
| 05 照片視差放大 | ScrollTrigger | 整個通過視窗 | 未抽（視差） |

不列入：GA 的 `section_view` 門檻（`useGaViewAt`、`v-ga-view`）、資源預載的 `whenNear`、畫面外暫停的 IntersectionObserver，它們不影響手感。
`useScrollBlur` 非 pin 模式的預設（`top 85%` → `center 50%`）目前沒有元件使用。

## 2. 觀察：不一致的地方

1. **原地淡入淡出長度**：24（PinText）、25（Hero 字）、28（大標、02 圖表）、30（超哥字幕）、40（超哥火燒字幕淡入）、50～60（結尾導購）。同類動態最多差 2.5 倍。
2. **停留長度**：PinText 72、大標 84、圖表 35～42。
3. **模糊全清**：PinText 54、大標 63。
4. **分段長度**：70（圖表權重 1）、80（插畫、長條圖）、100（屏東）。
5. **觸發條件**：有的看「過線」（50％），有的看「可見比例」（0.3、0.5）。比例對高的元素要捲比較多才觸發，對矮的元素很快觸發，位置不固定。
6. **捲動切換、時間播放**：04 屏東、插畫切段後以秒數播放，捲得快時動畫還沒播完就切到下一段；其他分段都綁捲動。
7. **舞台高度基準**：PinText、大標、04 的舞台是 100svh，Hero、超哥故事是 100lvh。手機上 svh 比 lvh 少一條工具列高，同樣的 vh 設定捲動距離差約 5～10vh。

## 3. 調整建議（第 3 步，逐項做）

依影響範圍由小到大，每項調完捲一遍確認再做下一項：

1. 原地淡入淡出：PinText、大標先收成同一個值（例如都 28），再看 Hero、超哥字幕要不要跟。
2. 模糊全清：PinText 與大標對齊（同為「淡入完成後再捲 X」）。
3. 觸發條件：`reveal.*` 改成看線，與 `focusLine` 同一條。
4. 分段長度：04 三段先統一（80 或 100），再看圖表權重單位。
5. 停留長度：定一個基準 hold，PinText、大標、圖表停留往它靠。

場景時間軸（B 類）改動牽涉分鏡、素材銜接，放到最後，且要同步更新 `no-trapped-escape-transitions.md`。
