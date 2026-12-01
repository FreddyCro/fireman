# 設計稿 1130 更新：黃綠色標籤與修改紀錄

- 設計稿：Figma「消防員殉職 (Copy1130)」`asZCV0DNUOlA1ROJ8CNhqk`，頁面「定版1106 (CH)」「定版1106 (EN)」。
- 黃綠色標籤：CH 頁 pc 區左側的 `Group 12693`（`6002:1269`），共 16 張便條、2 張附圖。
- 範圍：section 2、section 3、ending。[FEEDBACK_2.md](FEEDBACK_2.md) 那一條就是標籤 1 的前半。
- 優先順序：**FEEDBACK（`architecture/FEEDBACK_*.md`）＞本次（1130）設計稿＞過去設計稿**。舊版畫格殘留的舊字（如 2013.09.27）以最新畫格為準。

## 一、標籤狀態

✅ 完成　🟡 先做模擬／定位，等設計師正式稿

| # | 區塊 | 標籤 | 狀態 |
|---|---|---|---|
| 1、6 | 02 台中、03 屏東 | 年分、標題字距 0；英文內文靠左 | ✅ |
| 2、6 | 案例區 | 左欄頂端齊右欄文件小字分隔線下 10px，上捲到中央才 sticky | ✅ |
| 3 | 02 受訪者卡 | 英文簡歷更新、中文「曾任」 | ✅（新照片待換，見第三節） |
| 4 | 02 應變順序 | 中英文 SVG 從 Figma 重出，三張共用座標框 | ✅ |
| 5 | 03 章節大標（英） | 公司名改「Ming-Yang International」 | ✅ 稿上是文字圖層，自行從 Figma 輸出外框 SVG（`violation/title0101_en_{pc,pad,mob}.svg`） |
| 7、11 | 03 文件小字 | 兩行版本 | ✅ 屏東照稿寫「名揚國際」；桃園照便條寫「報告機關」 |
| 8、10、12 | 03 文件翻譯框 | 英文翻譯＋底色遮罩 | ✅ |
| 9 | 03 屏東情境圖 | 第三步保留「C40-P存放過量」 | ✅ |
| 13 | 03 桃園照片 | 英文疊字（照便條的句子） | ✅ |
| 14 | 03 圖表 | 改成跟 02 殉職數圖表一樣的量化排列 | 🟡 pc 先照 02 模擬（見第二節）；pad、mob 維持 pin 圖表 |
| 15 | 03 | 機器狗段落 | ✅ |
| 16 | ending | 大圖 1280 以上滿版 | ✅ |
| 17 | ending | 照片區排列與尺寸、小字圖說 | 🟡 已照 EN 稿定位（見第二節）；**圖說還沒出稿** |
| 18 | ending | 最後一張照片原位定住，再跟所有照片一起淡出 | ✅ |
| 19 | ending | 導購白框、無線 | ✅ |
| 20 | ending | 名單黑底、英文版、動畫師中文名 | ✅（英文人名待提供，見第三節） |

## 二、實作上要知道的判斷

### 03 圖表 pc 捲動動畫（標籤 14，模擬稿）

- `03.violation/ViolationFireChart.vue`＋`utils/03.violation/fireChart.ts`，時間軸與版面照 02 的 `NoTrappedFireChart`：前 10 年點陣 → 近 10 年往上增加（數字跳動、標出增加數）→ 收到各剩一顆 → 移到 2004 長條底部 → 22 年長條向右長出。
- 1 點 = 1 件，一列 50 點、間距 4、點 2.4（件數比 02 少一個數量級，點放大才撐得出量體）；工廠 #ED7223、倉庫 #C1A165。
- 前後都是一般捲動的段落，舞台不做原地淡入淡出（跟 02 不同）。訪談段落從 PinChart 的 slot 搬到 section，pc、pad、mob 共用。
- 標題、圖例沿用稿上 PinChart 兩張的文案：設計稿 1、2 用各自的標題，最後一幕長條圖用第二張（近 10 年）的標題與圖例。
- 數字以 desktop 稿為主：點陣用圖例的總數（工廠 2947 → 4337、倉庫 1193 → 3056）；長條照稿上畫的高度（＝ `diagram.svg`，逐年數字由此反推，800 件 = 336.04px）。稿上工廠 2015–2025 的長條加總是 5035、圖例寫 4337，兩者不同，照稿不改。

### ending 照片區定位（標籤 17）

- 依 EN 頁：pc 1280 `2464:2149`（大圖滿版）／`2464:2276`（大圖縮小後），1920 `2464:2987`／`2464:3011`，pad `2464:15993`／`2464:16330`。
- 照片彼此的位置沒變；改的是**大圖縮小後的落點**：縮到原大圖的右下角（pc 在大圖 y=322、底邊對齊大圖底 518），照片緊貼在旁邊。原本落在 y=92，跟照片之間空一大塊。
- 1920 稿＝1280 × 1.5、pad 稿＝pc × 0.6：拼貼改成隨視窗寬等比放大（pad 768 起、pc 到 1920 為止）。mob 稿沒變。

### 其他

- 03 圖表註解：中英文稿都只有「資料來源」一行，`chart.note` 拿掉（`PinChartCopy.note` 改成選填）。
- 02 圖表英文 `chart.*` 換成 EN 稿譯文（稿上「35085件」「4234件」是筆誤，寫 35085、14234）。
- 「此處英文版素材另外出」＝工程師自己從 Figma 輸出 SVG。逐一比對過：02、04 英文大標，02、03 三個殉職人數（各三載具）跟現有檔案的路徑資料完全相同，不用換；需要重出的只有 03 英文大標（標籤 5）與應變順序（標籤 4）。
- 超哥故事「水濂洞」是正確寫法。
- 英文內文照稿用 Noto Sans TC，彎撇號 ’ 會顯示成全形（如「Taichung’ s」，Figma 稿本身也是），不換字體。
- 「消防員恐被控告瀆職」：pc 稿仍有，但 FEEDBACK_1 要求刪掉，FEEDBACK 優先，維持刪除。

## 三、等設計師

- 標籤 14：03 工廠、倉庫件數圖表的點陣版正式稿（目前 pc 是照 02 模擬）。
- 標籤 17：ending 照片拼貼的小字圖說（半透明色塊壓在照片上），稿上照片群組裡還沒有文字圖層。
- 桃園情境圖（`spread` 兩張防火區劃示意圖）：換成深色底新插畫；第二張加疊字「排風管延燒路徑，火勢朝多樓層蔓延」（18 / 25 白字＋指向風管的直線），圖下加「圖 / 專案報告繪製示意參考」。
- 02 受訪者卡：張賢龢博士新的直式正式照（168×204）。

## 四、英文對照（EN 稿原文與自譯）

英文頁這些字原本缺譯或是暫譯，現在都補上了。「來源」欄：**稿上**＝EN 稿有原文，照抄；**自譯**＝EN 稿沒有原文，依文章內文與圖片內容翻譯，用語對齊文章英文版（屏東 Ming Yang International、桃園 Chin Poon、殉職人數 Firefighters Killed in the Line of Duty、圖表 Major Fires／Line-of-Duty Deaths）。

| 位置 | key | 類型 | 來源 | 中文 | 英文 |
|---|---|---|---|---|---|
| 02 台中 | `cases.taichung.countAlt` | alt | 稿上（殉職人數 SVG 的英文） | 2人殉職 | 2 Firefighters Killed in the Line of Duty |
| 02 台中 | `cases.taichung.items.clipping.alt` | alt | 自譯 | 2019年10月4日聯合報剪報〈沒人受困 也要控制火勢〉 | United Daily News clipping, October 4, 2019: "No One Trapped, but the Fire Still Has to Be Contained" |
| 02 台中 | `cases.taichung.items.aerial.alt` | alt | 自譯 | 台中大雅木材工廠大火現場，圖／台中市消防局提供 | The fire at a lumber factory in Taichung's Daya District. Photo courtesy of Taichung City Fire Department |
| 02 台中 | `cases.taichung.items.rescue.alt` | alt | 自譯 | 台中大雅鐵皮違建工廠惡火，消防員射水灌救 | Firefighters spray water on the blaze at an illegally built sheet-metal factory in Taichung's Daya District |
| 02 pc 圖表 | `fireChart.title` | 畫面 | 稿上（02 圖表第二張標題） | 近10年重大火災減少 殉職人數卻增加了 | Most Recent 10 Years: Fewer Major Fires, More Firefighter Deaths |
| 02 pc 圖表 | `fireChart.chartTitle` | 畫面 | 自譯 | 20年間殉職數並未因為重大火災數下降而減少 | Over 20 Years, Line-of-Duty Deaths Did Not Fall as Major Fires Declined |
| 02 受訪者卡 | `profile.alt` | alt | 稿上（卡片姓名） | 張賢龢博士受訪照 | Ray Hsienho Chang, Ph.D. |
| 02 美福 | `meifu.alt.0` | alt | 自譯 | 美福倉儲火災。桃園市消防局提供 | The Meifu warehouse fire. Photo courtesy of Taoyuan City Fire Department |
| 02 美福 | `meifu.alt.1` | alt | 自譯（用語對齊稿上圖說） | 美福倉儲南面4樓冷凍庫房起火悶燒，消防員以雲梯車打熄火點 | Firefighters on an aerial ladder put out the fire smoldering in a fourth-floor freezer room on the south side of the Meifu warehouse |
| 02 超哥字幕 | `escape.fire` | 畫面 | 稿上（兩個字幕圖層合併） | 超哥說這是近年最感到生死一線間的經驗，該工廠已經燒了一天，第二天已燒得一塌糊塗...... | Chao described it as one of his closest brushes with death in recent years. The factory had already been burning for a day. By the second day, the interior was a wreck. |
| 02 超哥字幕 | `escape.stair` | 畫面 | 稿上（超哥插畫字幕） | 之前弟兄們射了很多水都從樓梯流下來，很像進入一個水濂洞。 | The crews before us had sprayed so much water that it was pouring down the stairs. Going in felt like walking through a waterfall. |
| 02 超哥字幕 | `escape.acid` | 畫面 | 稿上（超哥插畫字幕） | 外面的人跟我說，試紙測試地上的水，顯示PH值為強酸，雖然我們的裝備是抗腐蝕的，我還是有點猶豫，但最後還是直接進去了。 | Someone outside told me they had tested the water on the ground with pH paper. It was strongly acidic. Our gear was corrosion-resistant, but I still hesitated. In the end, I went in anyway. |
| 02 超哥字幕 | `escape.corridor` | 畫面 | 稿上（超哥插畫字幕） | 沿路上檢查行經之處有無危險的東西，先打開一個房間.... | As we moved through the building, we checked for hazards along the way. I opened the door to one room… |
| 02 超哥字幕 | `escape.labels` | 畫面 | 稿上（超哥插畫字幕） | 上面寫了XX氫氣、XX烷之類的，反正看起來都是易燃品，但那間房間還沒有燒起來 | There were labels mentioning hydrogen, some kind of alkane—everything looked flammable. But that room hadn’t caught fire yet. |
| 02 超哥字幕 | `escape.closeDoor` | 畫面 | 稿上（補上稿上漏的結尾引號） | 我就把房門關上，跟旁邊的同事說這裡不宜久留我們先繼續走。 | I closed the door and told the colleague beside me, ‘We shouldn’t stay here. Let’s keep moving.’ |
| 02 超哥字幕 | `escape.explosion` | 畫面 | 稿上（超哥插畫字幕） | 當天下午，我和弟兄第二輪進去，還沒走到執行任務的地點，就聽到早上檢查的房間發生了一聲爆炸！還有快速的氣體流動聲... | That afternoon, we went in for a second time. Before we even reached the area where we were supposed to work, we heard an explosion from the room we’d checked that morning, followed by the sound of gas rushing out. |
| 02 超哥字幕 | `escape.run` | 畫面 | 稿上（超哥插畫字幕） | 我說趕快跑！然後連滾帶爬逃出來...... | I shouted, ‘Run!’ We scrambled out… |
| 02 超哥字幕 | `escape.burn` | 畫面 | 稿上（超哥插畫字幕） | 後來火勢更猛烈，燒到外牆磁磚剝落，玻璃都熔化了，一直燒到三天後火勢才被撲滅。 | The fire grew even more intense. Tiles fell off the exterior walls, and the glass melted. It wasn’t until three days later that the fire was finally put out. |
| 03 屏東 | `cases.pingtung.countAlt` | alt | 稿上（殉職人數 SVG 的英文） | 4人殉職 | 4 Firefighters Killed in the Line of Duty |
| 03 屏東 | `cases.pingtung.items.cause.alt` | alt | 自譯 | 明揚國際後火災案專案報告：消防人員經爆炸引發火災波及而死亡 | Special report on the Ming Yang International fire: Firefighters died after being caught in the fire set off by the explosion |
| 03 屏東 | `cases.pingtung.items.storage.alt` | alt | 自譯（用語對齊稿上情境圖標題） | 明揚倉庫超量堆放 C40-P 情境圖 | Illustration of the excessive C40-P stored in the Ming Yang warehouse |
| 03 屏東 | `cases.pingtung.items.sds.alt` | alt | 自譯 | 明揚國際後火災案專案報告：化學品安全資料表未置於工作場所易取得之處 | Special report on the Ming Yang International fire: Chemical safety data sheets were not kept where workers could easily reach them |
| 03 屏東 | `cases.pingtung.items.conceal.alt` | alt | 自譯 | 明揚國際後火災案專案報告：業者隱匿使用並超量存放公共危險物品 | Special report on the Ming Yang International fire: The company concealed its use of hazardous materials and stored them above permitted amounts |
| 03 桃園 | `cases.taoyuan.countAlt` | alt | 稿上（殉職人數 SVG 的英文） | 6人殉職 | 6 Firefighters Killed in the Line of Duty |
| 03 桃園 | `cases.taoyuan.items.report.alt` | alt | 自譯（用語對齊稿上文件小字） | 全方位檢討策進專案報告：違章建築及防火區劃的破壞導致火災蔓延 | Comprehensive review and improvement report: Illegal construction and damaged fire barriers allowed the fire to spread |
| 03 桃園 | `cases.taoyuan.items.spread.alt` | alt | 自譯 | 敬鵬工廠防火區劃與火勢延燒路徑示意圖 | Illustration of the fire barriers at the Chin Poon factory and the path the fire took |
| 03 桃園 | `cases.taoyuan.items.ducts.alt` | alt | 稿上（標籤 13 疊字句） | 敬鵬工廠內排風管穿洞，破壞防火區劃 | Ventilation ducts penetrating walls at the Chin Poon factory compromised fire barriers |
| 03 桃園 | `cases.taoyuan.items.outside.alt` | alt | 稿上（標籤 13 疊字句） | 敬鵬工廠破壞防火區劃的排風管穿出室外 | Ventilation ducts at the Chin Poon factory extended outside through damaged fire barriers |
| ending | `hero.alt` | alt | 自譯 | 明揚國際科技廠區大火，火焰與濃煙吞沒廠房 | Fire and smoke engulf the Ming Yang International plant |
| ending 照片 | `photos.rest` | alt | 自譯 | 敬鵬大火後，同袍心情沉重，疲憊地坐在路邊擦拭汗水 | Heavy-hearted and exhausted, firefighters sit by the roadside wiping off sweat after the Chin Poon fire |
| ending 照片 | `photos.search` | alt | 自譯 | 高雄城中城大樓大火，消防員逐戶清查搜救 | Firefighters search the Chengzhongcheng building in Kaohsiung unit by unit after the fire |
| ending 照片 | `photos.sleep` | alt | 自譯 | 高雄城中城大樓大火，消防員累癱倒地而睡 | Exhausted firefighters fall asleep on the ground after the Chengzhongcheng building fire in Kaohsiung |
| ending 照片 | `photos.funeral` | alt | 自譯 | 台中殉職消防員謝志雄、張哲嘉公祭，同袍看追思影片泣不成聲 | Colleagues break down watching a memorial video at the funeral of Taichung firefighters Hsieh Chih-hsiung and Chang Che-chia |
| ending 照片 | `photos.meifu` | alt | 自譯 | 美福倉儲火災現場的消防員 | A firefighter at the Meifu warehouse fire |
| ending 照片 | `photos.luzhou` | alt | 自譯 | 新北蘆洲民宅火警，消防員搶救後累倒在地 | Firefighters collapse on the ground, exhausted, after battling a house fire in Luzhou, New Taipei |
| ending 照片 | `photos.quanzhou` | alt | 自譯 | 台北泉州路木造平房火警撲滅後，消防員累癱在地 | Exhausted firefighters lie on the ground after putting out a fire in wooden row houses on Quanzhou Road, Taipei |
| ending 照片 | `photos.search2` | alt | 自譯 | 高雄城中城大樓大火，消防員在現場搜救 | Firefighters search the scene of the Chengzhongcheng building fire in Kaohsiung |
| ending 照片 | `photos.feili` | alt | 自譯 | 高雄翡麗婚紗門市火警，女消防員在第一波搶救後脫下消防衣補充水分 | A firefighter rehydrates after taking off her gear following the first wave of firefighting at a bridal shop fire in Kaohsiung |
| ending 照片 | `photos.sleep2` | alt | 自譯 | 高雄城中城大樓大火，消防員累癱倒地而睡 | Exhausted firefighters fall asleep on the ground after the Chengzhongcheng building fire in Kaohsiung |
| ending 照片 | `photos.gear` | alt | 自譯 | 敬鵬大火後，搶救一夜的消防員脫下滿身大汗的消防衣 | A firefighter takes off his sweat-soaked turnout gear after battling the Chin Poon fire all night |

## 五、進度紀錄

| commit | 內容 |
|---|---|
| `1f679e5` | 中文改稿、美福缺字、文件小字兩行（7、11）、屏東第三步標題（9）、機器狗段落（15）、「曾任」 |
| `4722974` | 英文整批換稿、受訪者卡英文版（3）、翻譯框（8、10、12）、桃園英文疊字（13）、桃園情境圖第二張英文標題 |
| `b02ae89` | 案例區字距 0、英文靠左（1、6）、左欄到中央才定住（2）、情境圖 362 → 400 |
| `ded88d3` | ending：大圖滿版（16）、最後一張照片原位定住後一起淡出（18）、導購白框（19）、名單黑底與動畫師（20） |
| `7af2c11` | 案例區左欄頂端改在文件小字分隔線下 10px |
| `60dbc23` | 應變順序中英文 SVG 重出（4）、美福英文圖說換行 |
| `62509f4` | 03 英文大標 SVG（5） |
| `4a1673b` | 屏東文件小字「名揚國際」 |
| `e01cd43` | 02 圖表英文換成 EN 稿譯文 |
| `de8e11d` | 03 圖表拿掉註解 |
| `ace5006` | 03 圖表 pc 量化排列捲動動畫（14，模擬） |
| `396f0cd` | ending 大圖縮小落點、拼貼隨寬放大（17） |
| `94d336b` | 刪除未引用的舊應變順序 SVG `no-trapped/n030{1,2,3}_*.svg`（18 個，要找回看 git 紀錄） |
| `3396f32` | 文件整理、規格優先順序 memory |
| `ff64965` | 英文 alt 與暫譯補齊（第四節對照表） |
| `536538d` | 超哥字幕、02 pc 圖表標題改用 EN 稿原文；對照表加來源欄 |
