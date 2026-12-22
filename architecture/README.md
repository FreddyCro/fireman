# architecture/

專案的設計文件目錄，進版控（公開 repo）。

## 什麼放這裡

只放「之後維護、修改程式時用得到」的文件：現行做法、取捨、怎麼改回去、命名規則。
已經做完的工作清單、校稿清單、進行中的回饋表、草稿放 `temp/`（不進版控）。

公開 repo 不寫：Figma fileKey、內部試算表或雲端連結、本機路徑、還沒發布的編輯查核內容、非公開人士的聯絡方式。Figma 只寫檔名、頁面名和 node id。

## 命名慣例

| 類型 | 檔名 | 說明 |
|---|---|---|
| 單一功能設計 | `YYYY-MM-DD-<topic>-design.md` | 動手實作前寫下的設計與取捨，日期是開始設計的那天 |
| 主題整理 | `<topic>.md` | 跨多個設計、需要長期維護的主題（如 `viewport-height.md`、`scroll-timing.md`） |
| 素材命名 | `assets-naming.md` | UPic / UVid 的素材檔名規則與改名清單 |
| 回饋紀錄 | `FEEDBACK_<n>.md` | 已處理完、程式註解會引用條目編號的回饋（如 `FEEDBACK_1.md` 的「超哥-4」） |
| 進行中的回饋 | 放 `temp/architecture/` | 設計師回饋與修改計畫（`FEEDBACK_<MMDD>.md`），表格還在變動、含內部時程，不進版控。處理完、程式註解要引用時再整理成 `FEEDBACK_<n>.md` 放這裡 |
| 已被取代 | `archive/` | 已被新設計取代，但程式註解還指向它，或保留引擎 API 等脈絡的設計 |
