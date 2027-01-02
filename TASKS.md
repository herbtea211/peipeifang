# 任務清單（TASKS）— 第二輪待辦

狀態說明：`[ ]` 待辦、`[/]` 進行中、`[!]` 卡關需決策

- [ ] T1: 原生實機驗證啟動、Auth 導覽、Android 雙按返回（`f33bddb`）與 Safe Area — 驗收：AC-1、AC-2 實機通過並記錄裝置與系統版本
- [ ] T2: 原生實機驗證 UI-06（Android OTP 6 格不重疊）與鍵盤／AutoFill — 驗收：AC-3 實機通過
- [ ] T3: 原生實機驗證 Alert、頁內確認互斥（P25／P30）、Snackbar FIFO／P28-A 與讀屏 — 驗收：AC-4 實機通過
- [x] T4: 修復 P1-06（`once` Focus guard 釋放，未改動 Edit 額外讀取邏輯），並將 P1-05（Web Forward 限制）標記為 Deferred（行動裝置優先） — 驗收：AC-5 已確認修法與延後決策
- [ ] T5: 正式 Supabase Auth 導入時驗證並解除 Release Blocker P29（F03-A／F03-B） — 驗收：AC-5 之 F03-A／F03-B 故障注入通過
