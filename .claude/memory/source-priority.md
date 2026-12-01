---
name: source-priority
description: 規格衝突時的優先順序：FEEDBACK 文件 > 最新設計稿 > 過去設計稿
metadata:
  type: feedback
---

規格來源互相衝突時，依序採用：`architecture/FEEDBACK_*.md` ＞ 最新一版 Figma 設計稿 ＞ 過去設計稿（含同一份稿裡沒更新的舊畫格）。

**Why:** 使用者（2026-12-01）明確定下「FEEDBACK>新設計稿>過去設計稿」。例：1130 pc 稿仍有「消防員恐被控告瀆職」，但 FEEDBACK_1 要求刪除，結論是維持刪除。

同一版稿裡以 desktop（pc）稿為主（使用者 2026-12-01：「desktop 為主!!」）。例：03 工廠圖表稿上長條加總與圖例數字不一致，照 desktop 稿原樣做，不另外請編輯確認。

**How to apply:** 設計稿上的疑問（便條 vs 畫格、各畫格寫法不一、稿面數字前後不一）先以最新稿的 desktop 版為準，不必等設計師或編輯回覆；但最新稿跟 FEEDBACK 衝突時照 FEEDBACK。相關：[[i18n-zh-primary]]、[[figma-section-map]]
