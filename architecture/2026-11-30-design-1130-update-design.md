# 設計稿 1130 更新：黃綠色標籤與修改計畫

- 設計稿：Figma「消防員殉職 (Copy1130)」`asZCV0DNUOlA1ROJ8CNhqk`，頁面「定版1106 (CH)」。
- 黃綠色標籤：pc 區左側的 `Group 12693`（`6002:1269`），共 16 張便條、2 張附圖。
- 比對基準：branch `0.2.0`（`bdd4208`）；實作完成於 `60dbc23`（見第六節）。
- 範圍：section 2、section 3、ending。[FEEDBACK_2.md](FEEDBACK_2.md) 那一條就是標籤 1 的前半。

## 一、標籤逐條對照

狀態：⬜ 待做　🟡 等設計師　✅ 已完成

### section 2

| # | 標籤內容 | 適用 | 現況與做法 | 狀態 |
|---|---|---|---|---|
| 1 | 台中案件區：年分、標題 Letter Spacing 改 0%；英文案件說明不要齊頭齊尾（以下案例都要改） | 中、英 | `CaseStory.scss` 日期 0.14em、標題 0.1em → 0；英文內文 `text-align` 改靠左（`:lang(en)`），中文維持 | ✅ 日期、標題字距 0（三載具）；英文內文靠左、字距 0（照 EN pc 台中稿）；英文文件小字靠左、字距 0；中文文件小字、情境圖標題不動 |
| 2 | 案件標題要跟右側文字圖像**齊頂**，一起上滑，之後左側標題才在中央定住（以下案例都要改） | 中、英 | 現在左欄一開始就垂直置中。改成：左欄頂端對齊右欄第一個項目，隨頁面上捲，到達畫面中央才 sticky。附圖 `6002:1247` | ✅ pc 左欄頂端＝右欄文件小字分隔線下 10px（使用者指定；稿上三個案例的差距不一，只有中文屏東剛好 10）。JS 量文件小字高度寫成 `--lead-h`，左欄 `padding-top: calc(var(--lead-h) + 10px)`，小字行數不同也成立；sticky `top: min(50vh − 左欄高/2, 100vh − 左欄高)`，比畫面高時底部貼齊 |
| 3 | 張賢龢博士英文簡歷文字已更新 | 英 | 從 EN 頁抓新文字更新 `en` 的 `profile.bio`。中文 pc 稿同時把「現任」改成「曾任」、照片換新的直式正式照（168×204） | ✅ 中文「曾任」、英文 name／bio 與英文卡版面（`:lang(en)`：pc 卡寬 820、間距 20、姓名 18、簡歷 12/20 齊頭齊尾；pad、mob 沒有新版英文稿，字級同 pc）已改。新照片見第四節 6 |
| 4 | 3 項應變順序：中英文素材重新輸出 SVG，確認對齊，不要用元件直接匯入以免 load 不出來 | 中、英 | 從 Figma 自行重出：同一語系三張共用同一座標框（中文 370 寬、文字欄 x=101；英文 491 寬、x=87），文字皆外框路徑。英文改用 `priority-{1,2,3}_en.svg`，拿掉文字 fallback。三載具共用 pc 這組等比縮放（pad、mob 稿三行本身沒對齊） | ✅ |

### section 3

| # | 標籤內容 | 適用 | 現況與做法 | 狀態 |
|---|---|---|---|---|
| 5 | 章節大標英文「Ming-Yang International and Chin Poon Claim the Lives of 10 Firefighters」明揚公司名翻錯，校正後 SVG 重出 | 英 | 等新的 `title0101_en_*.svg`。英文內文的公司名也要一起改，見「要問設計師」 | 🟡 |
| 6 | 屏東案件區：同標籤 1、2 | 中、英 | 跟 1、2 一起做（共用元件） | ✅ |
| 7 | 屏東文件上方小字要改 | 中、英 | 中：「9月22日屏東市名揚國際火災案」專題報告／2023.09.27—報告機關：內政部。英：Special report on the September 22 fire at Launch Technologies in Pingtung City／2023.09.27 — Ministry of the Interior。兩行，16 / 25。`heading.lines` 一行一筆；中文「名揚」先寫成「明揚」（見要問設計師 12） | ✅ |
| 8 | 屏東檔案照片 01 加英文翻譯（文字＋底色遮罩） | 英 | `en` 的 `cause.translation`。機制已有（台中 `bdd4208`） | ✅ |
| 9 | 示意圖上方文字「C40-P 存放過量」滾動後文字需保留，不要不見 | 中、英 | 現在第三步（起火）沒有標題。`steps.c` 補上 `title` | ✅ |
| 10 | 屏東檔案照片 03、04 加英文翻譯 | 英 | `en` 的 `sds.translation`、`conceal.translation` | ✅ |
| 11 | 桃園文件上方小字要改 | 中、英 | 中：1070428桃園市敬鵬工廠火災全方位檢討／策進專案報告 2019.1.15—報告機關：內政部。英：Comprehensive review and improvement report on the April 28, 2018 fire at Chin Poon Industrial in Taoyuan City／2019.01.15 — Ministry of the Interior。pc 稿寫「主管機關」，照便條用「報告機關」（見要問設計師 13） | ✅ |
| 12 | 桃園檔案照片 01 加英文翻譯 | 英 | `en` 的 `report.translation` | ✅ |
| 13 | 桃園照片 03、04 加英文翻譯 | 英 | 照片疊字的英文：03「Ventilation ducts penetrating walls compromised fire barriers.」、04「Ventilation ducts extended outside through damaged fire barriers.」（18 / 25）。英文較長需換行，`cases.ts` 的疊字位置要能給英文寬度。EN 頁另有這兩句的排版（`2837:719`、`2837:732`）：照它用 `overlayText.en`、`arrows[].en` 給英文位置（03 字 (56, 228) 寬 295、向下箭頭移到 (214, 281)；04 靠左 (30, 17) 寬 244、箭頭移到 (57, 93)） | ✅ |
| 14 | 工廠、倉庫圖表會調整成跟第一個殉職數圖表一樣的量化形式排列 | 中、英 | 設計師會再出稿；出稿後比照 02 圖表的捲動動畫做法 | 🟡 |
| 15 | 內文多加一段（機器狗），中文跟翻譯都要 | 中、英 | 加在 03 圖表下方鄭少書那段之後：`quotes` 多一筆（中英文見標籤 `6003:1299`）。中文 pc 主欄還沒放這段；英文頁放在 quotes 最後一段 | ✅ |

翻譯框規格（附圖 `6002:1283`）：底色 `#525252` opacity 80% multiply；Noto Sans TC Regular 12 / 20 白字；疊在放大後的文件底部。

### ending

| # | 標籤內容 | 現況與做法 | 狀態 |
|---|---|---|---|
| 16 | `sec-ending__hero-img` 圖片 1280px 以上要滿版 | 現在拼貼框最大 1280，大螢幕時大圖縮小後兩側留黑。大圖起始狀態要蓋滿視窗寬 | ✅ 直接載入時起點本來就滿版；問題出在換視窗大小（例如 1280 載入後拉到 1920）：dock 起點只在建立時算一次，拉寬後大圖仍是舊寬度、兩側露黑。起點改成函式，refresh 時重算 |
| 17 | 大圖照片區：排列與圖像尺寸會改，還會加小字圖說（透明度色塊壓在圖上），設計師在 Figma 改好再另行說明 | 等新稿 | 🟡 |
| 18 | 最後一張照片不要移動，到畫面中央定住，再跟所有照片一起淡出 | 現在是從拼貼下方移到中央、停留、再單獨換成導購。改成：照片在拼貼裡原位捲到畫面中央時定住，不做位移與縮放，之後與其他照片一起淡出，再出導購 | ✅ 最後一張照片（gear）併入拼貼（位置照各載具稿：pc (555, 1598) 171、pad (333, 959) 103、mob (0, 3321) 414）。中心到畫面中線時整個拼貼 sticky 定住（Q3 預設），停 60vh → 照片一起淡出 60vh → 導購淡入 50vh → 再停 40vh 後鬆開；往回捲完整還原。mob 稿最後一幕的 260 寬是舊版「移到中央並縮小」的畫法，依標籤不縮放，維持 414 |
| 19 | 導購區：樣式參照 Figma，白框、沒有白線的版本，「訂閱支持」要跟白框置中 | 現在平板以上是紅框＋標題下紅線。改成三個載具都用白框、無線，按鈕文字與箭頭在框內置中 | ✅ 白框 1px、高 36、最小寬 120，左右內距 16／14、文字與箭頭間距 6，箭頭下移 1px 對齊字的中線（照稿）；標題無線。間距 mob 標題→內文→按鈕 12／12，pad、pc 10／26。英文照 EN pc 稿：標題行高 35、內文靠左 |
| 20 | 製作人員 credit：黑色背景，加做英文版，中文版補上動畫師中文名 | footer 由共用元件處理，名單在 `locales/{zh,en}/footer.json`。稿上動畫是「陳彥勛、王建盛、楊鎬維、柳佳妘」 | ✅ 黑底（`AppFooter.vue`，X 圖示改 #919293）、動畫師補名。`credits` 改成以 key 對應的物件，英文可以只給職稱：EN 頁稿上只翻了 Visual storyteller、人名仍是中文，其餘職稱自譯，人名與單位名待提供官方英文拼法（目前英文頁用中文補） |

## 二、標籤以外，稿上也改了的

### 中文文案

| 位置 | 現在 | 1130 稿 | 狀態 |
|---|---|---|---|
| 02 導言 | …而因火場救援的殉職人數卻有增無減 | …然而火場殉職的消防員數卻有增無減。 | ✅ |
| 02 留學故事第一句 | 曾被鄰座同學這樣反問讓他印象深刻。 | 曾與鄰座同學討論到消防員入火場救災的原則，使他印象深刻。 | ✅ |
| 02 留學故事 | …直接打到火點，同學的反問： | …直接打到火點，沒想到同學的反問： | ✅ |
| 02 應變順序後第二段 | 從一家工廠救災死裡逃生的經驗。 | 從一家工廠死裡逃生的經驗。 | ✅ |
| 02 引言 | 我說快跑！ | 我大喊快跑！ | ✅ |
| 03 圖表標題 | 前10年工廠、倉庫火災件數已呈下降趨勢 | …件數逐年下降趨勢 | ✅ |
| 03 圖表下方第一段 | 最簡單的面向，就是… | 最直接的觀察，就是… | ✅ |

英文版對應句子要一起校（都在第三節的整批換稿裡）。

逐字比對 pc 稿後，其餘中文與稿一致，只有下列出入（未改）：

- 03 圖表 `chart.note`：pc 稿只有「資料來源」一行，沒有「註：…擴大統計範圍。」；要不要拿掉待確認。
- 稿上殘留的空白：屏東內文「『C40-P架橋劑』 於倉庫」、桃園內文「熊熊火焰， 敬鵬工業」，視為稿面筆誤。
- 超哥故事「水濂洞」稿與現況一致，疑為「水簾洞」。
- 舊版畫格還留著 2013.09.27、「違法於倉庫堆放…的化學品」等舊字，以最新畫格為準。

### 現有文案缺字（不是改稿，是錯誤）

02 美福段落：第一段結尾「…較為謹慎。」，第二段從「估策略慢慢…」開始，中間少了「，當時消防員到場，火勢已快速在室內悶燒，倉儲鋼板非常堅固難破壞，評估策略慢慢從外部推進滅火。」要補回。✅ 照 pc 稿：補進第一段結尾，第二段從「大火連燒21天」開始。

### 桃園情境圖

- 兩張都換成深色底的新插畫，現在用的是淺色舊圖。稿上註明出圖沒有文字，文字做在圖面上。
- 第二張加疊字「排風管延燒路徑，火勢朝多樓層蔓延」（18 / 25 白字，附一條指向風管的直線），圖下加一行「圖 / 專案報告繪製示意參考」。
- 新標註：示意圖原本 362，放大到 **400**（現在放大到 500）。✅ pad、pc 情境圖 active 改 400（pc 稿桃園 362 → 400；pad 稿沒畫 active，比照 pc）；mob 稿沒變，維持 362 → 414 滿版。屏東、桃園兩張情境圖都套用。

## 三、英文頁（定版1106 (EN)）

英文頁沒有黃綠色便條，標籤只貼在中文頁（標「英文版」「中文、英文版」的那幾張）。英文頁主欄 `2464:1099` 的文字跟目前 `app/locales/en` 逐句比對如下。

### 已經跟稿一致

02 兩難段落 `dilemma`、台中案例（日期、標題、內文、文件小字、翻譯框）、03 開頭段落 `opening`、屏東與桃園案例的日期、標題、內文、情境圖標題、導購標題。

### 跟稿不一致，要換成稿上的英文

目前這些是早期自譯的版本，稿上是校過的正式譯文。

| 位置 | key | 稿上的英文（開頭） | 狀態 |
|---|---|---|---|
| 02 導言標題 | `intro.title` | 27 Firefighters Dead in a Decade: The Systemic Breaches Inside the Fire Service | ✅ |
| 02 導言 | `intro.lead` | According to the National Fire Agency’s annual reports, the number of major fires fell sharply… | ✅ |
| 02 圖表 | `chart.*` | Earlier 10 Years: Major Fires Declined Steadily／Major Fires: 35085／Line-of-Duty Deaths: 17／Note: On Jan. 1, 2017, Taiwan's National Fire Agency revised…（不在本份範圍，轉給負責的人） | ⬜ |
| 02 過場段落 | `transition` | The factors behind firefighter deaths are complex. For this special report, we spoke with Ray Hsienho Chang, Ph.D.… | ✅ |
| 02 章節大標 | `title`（alt） | If No One Is Trapped, Why Send Firefighters Inside? | ✅ |
| 02 留學故事 | `story` | Dr. Chang Hsien-ho, now a tenured associate professor… recalled this question in a column for UDN’s Opinion platform. …（整段重寫，連結位置要重切） | ✅ |
| 02 受訪者卡 | `profile.name`、`profile.bio` | Ray Hsienho Chang, Ph.D.／Dr. Ray Hsienho Chang is an internationally recognized disaster management and emergency response expert…（標籤 3；比現在長很多） | ✅ |
| 02 應變順序引言 | `priorities.lead` | In our interview, Chang outlined three priorities that guide emergency response in the United States: | ✅ |
| 02 應變順序後兩段 | `afterPriorities` | Chang stressed that any increase in the risk of firefighter injury or death requires careful assessment… | ✅ |
| 02 引言 | `quote` | “I went into a factory where no one was trapped. Then I heard an explosion and the sound of gas rushing out. I shouted, ‘Run!’ We scrambled out…” | ✅ |
| 02 美福兩段與圖說 | `meifu.*` | Years later, on-site commanders' approach to assessing risks to firefighters has not completely changed…（圖說「Photo:」前換行，`white-space: pre-line`） | ✅ |
| 03 章節大標 | `title`（alt） | Ming-Yang International and Chin Poon Claim the Lives of 10 Firefighters（標籤 5：公司名會再校正） | ✅ |
| 03 文件小字 | `pingtung.heading`、`taoyuan.heading` | 標籤 7、11 | ✅ |
| 03 情境圖第二張標題 | `taoyuan…spread.steps.b.title` | Ventilation Ducts Breached Fire Barriers, Allowing Flames to Spread（英文目前沒有這個 key） | ✅ |
| 03 照片疊字 | `ducts.overlay`、`outside.overlay` | Ventilation Ducts Breached Fire Barriers／Ventilation Ducts Extended Outside Through Damaged Fire Barriers（跟標籤 13 的句子不同；照要問設計師 9 的預設用標籤 13 的句子） | ✅ |
| 03 圖表前段落 | `lead` | According to the National Fire Agency's 2025 Annual Fire Statistics Report, factory and warehouse fires nearly doubled… | ✅ |
| 03 圖表 | `chart.*` | Earlier 10 Years: Factory and Warehouse Fires Declined Steadily／Factories Fires: 2947／Warehouses Fires: 1193／Source: National Fire Agency, Ministry of the Interior — Annual Fire Statistics；第二張（主欄外 `2474:6542`）Most Recent 10 Years: Fires Surged and Remained High／Factory Fires: 4337／Warehouse Fires: 3056。稿上沒有註，`chart.note` 保留 | ✅ |
| 03 圖表下方段落 | `quotes` | Dr. Chang Hsien-ho stressed that factories must establish their own safety management systems…（稿上把鄭少書那段拆成兩段，加機器狗共四段） | ✅ |
| 導購內文 | `support.body` | Join United Daily News in holding the government accountable and serving the public interest. Help turn the power of journalism into a force for change. We deliver in-depth reporting… | ✅ |

### 英文頁的版面差異

- **受訪者卡**：姓名 18px，簡歷 12px、齊頭齊尾，整塊比中文高很多。✅ 已用 `:lang(en)` 分開（`NoTrapped.scss`）。EN 頁的 pad（`2464:15259`）、mob（`2464:13615`）還是舊版卡片與舊簡歷。
- **案例區**：日期寫成「October 3, 2019」，內文靠左（對應標籤 1）。
- **應變順序**：英文稿是文字圖層，已輸出成外框 SVG（標籤 4）。
- **綠字標註「此處英文版素材另外出」**：章節大標、殉職人數、應變順序、情境圖等英文素材會另外交付。
- **稿面的筆誤**：02 圖例「Major Fires: 35085件」殘留中文「件」，實作時去掉。

## 四、建議順序

1. 補回美福缺字。
2. 文案：標籤 7、9、11、15 與第二節的改稿（中、英）。
3. 英文：標籤 8、10、12、13、3，並把第三節列的英文文案整批換成稿上的譯文。
4. 案例區：標籤 1（字距、英文對齊）、標籤 2（齊頂後才定住）。
5. ending：標籤 16、18、19；標籤 20 的名單。
6. 等素材或新稿：標籤 4、5、14、17，桃園情境圖新插畫，受訪者新照片。

## 五、要問設計師

1. 明揚的英文名：標籤 7 寫 Launch Technologies，但翻譯框文字（標籤 10）仍寫 Ming Yang。內文與翻譯框要不要統一改？
2. 標籤 1 的「標題文字」是否包含文件上方小字、情境圖標題（現在也是 10% 字距）？
3. 標籤 18：最後一張照片定住時，其他照片是留在原位一起淡出，還是已經捲出畫面？（先照預設：整個拼貼一起定住，畫面上的照片留在原位一起淡出）
4. 受訪者新照片與「曾任」，pad、mob 稿還是舊的，是否同步？
5. 情境圖放大到 400 是否三個載具都適用？
6. 翻譯框在 pad、mob 沒有畫，是否照 pc？
7. pc 稿台中標題有一格寫「台中大雅**違建**工廠火災」，其他格沒有，以哪個為準？
8. pc 稿仍有「消防員恐被控告瀆職」，FEEDBACK_1 已決定刪除，維持刪除？
9. 桃園兩張照片的英文疊字：標籤 13 與英文頁稿面的句子不同，以哪個為準？
10. 張賢龢的英文名：稿上同時出現「Ray Hsienho Chang, Ph.D.」與「Dr. Chang Hsien-ho」，內文要不要統一？
11. 消促會的英文名：稿上同時出現 NAFR（National Association for Firefighters' Rights）與 Firefighters' Rights Promotion Association，以哪個為準？
12. 標籤 7 與 pc 稿都寫「9月22日屏東市**名揚**國際火災案」，其他地方都是「明揚」。先當筆誤寫成「明揚」，若報告原名真的是「名揚」再改回。
13. 標籤 11 寫「報告機關：內政部」，pc 稿畫格寫「主管機關：內政部」。先照便條（也跟屏東一致）。
14. pc 稿受訪者卡改成「曾任…副教授。曾任…組長」，「曾任」重複兩次，而留學故事開頭仍是「現任美國Embry-Riddle航空大學…」。張博士現在是否還在職？兩處要一致。

## 六、進度紀錄

| commit | 內容 |
|---|---|
| `1f679e5` | 中文改稿、美福缺字、文件小字兩行（標籤 7、11）、屏東第三步標題（9）、機器狗段落（15）、「曾任」 |
| `4722974` | 英文整批換稿、受訪者卡英文版（3）、翻譯框（8、10、12）、桃園英文疊字（13）、桃園情境圖第二張英文標題 |
| `b02ae89` | 案例區字距 0、英文靠左（1、6）、左欄到中央才定住（2）、情境圖 362 → 400 |
| `ded88d3` | ending：大圖滿版（16）、最後一張照片原位定住後一起淡出（18）、導購白框（19）、名單黑底與動畫師（20） |
| `7af2c11` | 案例區左欄頂端改在文件小字分隔線下 10px |
| `60dbc23` | 應變順序中英文 SVG 重出（4）、美福英文圖說換行 |

驗證：每批都跑 `pnpm test`（286 通過）、vue-tsc 沒有新增錯誤（既有 23 個），並用 headless Chrome 唯讀連 dev server 量過 414／768／1440（案例區另量 1280、1920）、中英文。

## 七、未決定（待使用者或編輯決定）

1. **英文名單人名**：英文頁稿上人名、單位名仍是中文，目前英文頁顯示中文。需要編輯提供正式英文拼法，補進 `en/footer.json` 的 `names`。英文職稱除 Visual storyteller 外是自譯，也請編輯確認。
2. **名單換行**：人名欄太窄，「報系資料照」「台中市消防局提供」等詞會被拆在兩行之間。要加寬欄位或讓詞不被拆開。
3. **名單佔位字**：「文字核閱」的「名名名」是佔位字，待換正式名字。
4. **英文彎撇號**：英文內文用 Noto Sans TC，彎撇號（’）顯示成全形，例如「Taichung’ s」，Figma 稿本身也是。要不要讓英文改用不含中文的字體。
5. **未引用的舊 SVG**：`public/img/no-trapped/n030{1,2,3}_{pc,pad,mob}.svg` 與 `_en_*` 版本是設計師先前匯出、目前沒有被引用，要不要刪。
6. **英文 alt**：稿上沒有英文可抄、沒有自己翻，英文頁會顯示中文：02 `taichung.countAlt`、`clipping`／`aerial`／`rescue`；03 `pingtung`、`taoyuan` 的 `countAlt` 與各 item 的 alt；ending `photos` 的 `search`、`sleep`、`luzhou`、`quanzhou`、`search2`、`sleep2`。
7. **英文暫譯段落**：`escape` 字幕、02 `fireChart`、`profile.alt`、`meifu.alt`、ending `hero.alt`、`photos.*` 在英文頁找不到原文，目前是暫譯。
8. **自行判斷、可能要回頭確認的**：英文案例內文字距也改成 0（交辦只有改對齊）；平板情境圖比照 pc 放大到 400；手機最後一張照片維持 414 不縮放（手機稿是舊版 260）；英文 pc 導購內文到按鈕沿用 26（英文稿 10）。
9. **等素材或新稿**：標籤 5（03 英文章節大標 SVG）、14（03 圖表改量化排列）、17（ending 照片區排列與圖說）、桃園情境圖新插畫與疊字、受訪者新直式照片。
10. **02 圖表英文 `chart.*`**：不在本份範圍，轉給負責的人。
11. 第五節「要問設計師」1–14 尚未回覆，目前都照預設處理。
