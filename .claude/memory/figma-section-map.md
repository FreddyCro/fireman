---
name: figma-section-map
description: 設計稿檔案與 hero 規格畫格的位置；稿上字型便條過時，以文字節點為準
metadata:
  type: reference
---

- 目前可用的設計稿：fileKey `mmAaiCU0Cpb7qsVwAezg8C`（「消防員殉職 (1203 Copy)」）。舊檔 `XAlLnWBD0FJPvXOYsCLpNx` 的 Figma MCP 回「沒有編輯權限」，讀不到。
- 頁面：`定版1106 (CH)` = 2423:4916、`定版1106 (EN)` = 2464:1095；各頁有 pc_1280px / pad-768px / mob-414px 三個 section。
- hero 規格：每個 section 上方（y ≈ -15800）有一排 414×736 畫格（1-3、3-1、4-1、Mob_414x736、名單欄），下方一排字型便條。CH pc 例：1-3 = 2616:2970、4-1 = 2616:2871；EN pc 例：1-3 = 2579:397、4-1 = 2579:298、名單欄 = 2587:254。
- **便條沒更新**（中文還寫 Noto Serif TC、英文寫 Noto Sans TC），以文字節點的 fontName / fontSize / lineHeight 為準（2026-12-04 確認）。中文稿有些中文字節點設成 Inter（替代字型顯示），程式用 Inter 打頭、Noto Sans TC 補字重現。
- 內文欄（整頁直排）：CH pc 2423:4972、pad 2423:25903、mob 2423:15657；EN pc 2464:1099、pad 2464:15260、mob 2464:13616。捲動動畫的後續狀態畫在 device section 的旁側 frame（如 04 圖表 `1v2`～`4v2`、屏東地圖 `pc_內文圖`），字級常跟內文欄那格不同，要兩邊都讀。
- 讀法：use_figma 唯讀腳本 + `getStyledTextSegments`，要排除隱藏的祖先節點（畫格裡留有隱藏的舊版文字）。

相關：[[source-priority]]、[[i18n-zh-primary]]
