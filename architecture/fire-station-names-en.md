# 消防分隊英文名稱查證

英文頁（`/en`）上出現的消防分隊名稱，對照官方英文與英文媒體的寫法，供校稿與日後補譯參考。
查證日期：2026-12-04。

## 結論

- 只有**基隆仁愛分隊**查得到官方英文：**Ren-ai Branch**（基隆市消防局英文站）。
- 屏東、新北的分隊**沒有官方英文名稱**：消防局英文站沒有分隊清單，政府開放資料也只有中文欄位。
  頁面上的英文照設計稿用羅馬拼音（Pingtung、Gongguan、Jianguo），不需要改。
- 各機關對「分隊」的英文說法不一：基隆用 Branch，新北開放資料用 squadron，文章英文版用 Fire Station。
  本專案沿用文章英文版的 **Fire Station**，不逐一套用各機關的說法。

## 頁面上出現的分隊

| 分隊 | 本專案英文 | 出現位置（key） | 官方英文 | 備註 |
|---|---|---|---|---|
| 屏東縣 屏東分隊 | Pingtung | `manpower.pingtung.stations.pingtung`；內文 steps[1] | 查無 | 設計稿 2464:3593 |
| 屏東縣 公館分隊 | Gongguan | `manpower.pingtung.stations.gongguan`；內文 steps[1] | 查無 | 舊名「屏東第二分隊」，2026-05-01 改名[^ptfd-rename] |
| 屏東縣 建國分隊 | Jianguo | `manpower.pingtung.stations.jianguo` | 查無 | 興建中，預計 2027 年底啟用，見下方「待確認」 |
| 屏東縣 屏三分隊 | Pingsan Fire Station | 內文 steps[1]、steps[2] | 查無 | 見下方「待確認」 |
| 新北市 永和分隊 | Yonghe | `manpower.deploy.maps.regions.newTaipei.caption` | 查無 | 新北消防局第七大隊 |
| 新北市 永利分隊 | Yongli | 同上 | 查無 | 新北消防局第七大隊 |
| 基隆市 仁愛分隊 | Ren'ai Fire Station | `hero.victim` | **Ren-ai Branch** | 官方[^klfd]、Taipei Times[^tt] 都寫 Ren-ai Branch |

## 待確認

1. **屏三分隊＝建國分隊？** 新聞報導屏東市第三分隊動土後已**正式命名為「建國分隊」**（位在建國路，工程經費 1.2 億元，預計 2027 年底啟用，編制約 15～18 人）[^udn-jianguo]。
   文章內文仍寫「屏三分隊／Pingsan Fire Station」，地圖標籤則照設計稿寫「建國分隊／Jianguo」，同一個分隊在同一段裡出現兩個名字。
   要請編輯決定：內文是否改成建國分隊（英文 Jianguo Fire Station），或在內文註明兩者是同一個分隊。
2. **仁愛分隊的拼法**：`hero.victim` 寫 Ren'ai Fire Station，官方和 Taipei Times 都是 Ren-ai Branch。
   差別只在撇號／連字號和 Station／Branch，屬於文章英文版的用字，要不要對齊官方由編輯決定。

## 查證來源

| 來源 | 結果 |
|---|---|
| 基隆市消防局英文站「分隊分布與聯絡電話」[^klfd] | 列出 Ren-ai Branch（2021-04-13 更新）。同一張表把信二分隊譯成 "Rescue and Aid Branch"，譯名品質不一，只當參考 |
| 新北市消防局英文站（[首頁](https://www.fire.ntpc.gov.tw/eng/PageFront)、[局長介紹](https://www.fire.ntpc.gov.tw/eng/PageStaffing?fid=210)） | 沒有分隊清單 |
| 政府資料開放平臺：[新北市消防據點](https://data.gov.tw/en/datasets/123899) | 欄位只有中文據點名稱、地址、電話、座標；英文說明用 "fire department and squadron" |
| 政府資料開放平臺：[屏東縣消防分隊名冊](https://data.gov.tw/en/datasets/146697) | 欄位只有單位、地址、電話，沒有英文名稱 |
| 屏東縣政府消防局網站 | 查證時無法連線（DNS 查無主機），未能確認是否有英文版 |
| 英文媒體：Taipei Times[^tt]、[Focus Taiwan](https://focustaiwan.tw/society/202601220005) | Taipei Times 寫 "the department's Ren-ai Branch"；Focus Taiwan 付費牆前的內文沒有寫分隊名稱 |

## 本次一併自譯的文案

英文稿沒有原文、依文章用語自譯（規則見 `.claude/memory/i18n-zh-primary.md`）：

| 位置 | key | 中文 | 英文 | 來源 |
|---|---|---|---|---|
| 04 分隊駐點地圖彈出視窗 | `manpower.deploy.maps.popupCount` | {count}件火災通報案 | {count} reported fires | 自譯：用語對齊圖例 "160 Reported Fires"；通報數最少 4 件，一律複數 |
| 04 分隊駐點地圖左箭頭（aria-label） | `manpower.deploy.maps.prev` | 上一個縣市 | Previous county/city | 自譯：四張圖有縣（屏東）也有市（新北、桃園、台中），所以寫 county/city |
| 04 分隊駐點地圖右箭頭（aria-label） | `manpower.deploy.maps.next` | 下一個縣市 | Next county/city | 同上 |

[^klfd]: 基隆市消防局，Branch distribution and contact line：<https://www.klfd.klcg.gov.tw/en/klfd2/2124.html>（中文版 <https://www.klfd.klcg.gov.tw/tw/klfd1/2006.html>）
[^tt]: Taipei Times，"Keelung house fire kills 2, including firefighter"，2026-01-22：<https://www.taipeitimes.com/News/taiwan/archives/2026/01/22/2003851045>
[^udn-jianguo]: 聯合新聞網：<https://udn.com/news/story/7320/9466975>、<https://udn.com/news/story/7320/9558442>；工商時報：<https://www.ctee.com.tw/news/20251219701371-431401>
[^ptfd-rename]: 同上聯合新聞網報導（屏東第二分隊 2026-05-01 起更名公館分隊，位置、轄區、編制不變）
