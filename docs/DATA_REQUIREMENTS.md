# 配配方｜資料需求

本文件隨 Page Integration 持續更新，記錄已確認的資料需求。核心頁面與操作流程完成並驗證後，以本文件作為後續 Supabase Database Schema 設計的依據。正式 Schema 於後端階段定案。

## 維護方式

- 每完成一個頁面或功能流程，更新本文件與開發進度。
- 僅將已確認的實體、欄位、型別和關聯列入對應表格。仍有疑問的需求放在「尚未確認的需求」。
- 每個頁面記錄 Read（讀取）、Write（新增、修改、刪除）與 Relation（跨頁面或資料實體關聯）。經確認無此需求時填「無」。
- 新需求影響既有資料時，在同一輪更新型別、共用 Mock Data 與受影響頁面，驗證跨頁一致性。重大調整需記錄原因與影響。

## 已確認的資料實體

| 實體 | 用途 | 確認來源或對應流程 |
| --- | --- | --- |
| Mock User | 識別測試使用者 | Auth 登入流程 |
| Mock Session | 保存目前模擬登入 | 啟動與登出 |
| OTP Challenge | 驗證及限制重發 | 登入與驗證 |
| Recipe Index Entry | 目前使用者的有效配方清單 | R02 Recipe Index |
| Recipe／Ingredient | 保存已建立配方、比例基準與材料排序 | R03 Add 與材料 Sheet |

## 已確認的資料欄位

| 實體 | 欄位 | TypeScript 型別 | 必填或選填 | 用途與規則 |
| --- | --- | --- | --- | --- |
| Mock User | id／provider | string／email、apple、google | 必填 | 正規化 Email 或 Provider 決定 Mock 身分 |
| Mock User | email | string | Email 登入時提供 | 社群登入使用固定 Mock 身分 |
| Mock Session | user | MockSession user | 必填 | 使用獨立的 AsyncStorage Session 鍵 |
| OTP Challenge | email／expiresAt／resendAt | string／number／number | 必填 | Email 為記憶體索引，時間為毫秒 |
| OTP Challenge | used／saving | boolean／boolean | 必填 | Session 保存完成後才消耗，保存期間鎖定同一 Challenge |
| Auth Context | verificationEmail | string 或 null | 暫存 | Login 與 Verify 共用，範圍限目前驗證流程的記憶體 |
| Verify UI | code | string | 表單狀態 | 六位數字，Mock 固定碼不持久保存 |
| Recipe Index Entry | id／userId／name／createdAt | string | 必填 | 路由識別、擁有者、顯示名稱與建立時間排序 |
| Recipe Index Entry | deletedAt | string 或 null | 必填 | null 表示有效，刪除項不顯示 |
| Recipe | originalQuantity／latestQuantity／unit | number／number／string | 建立時必填 | 初始兩份量相同，完整讀取驗證兩個數量與固定單位。Detail 失去 Navigation Focus 時單獨更新有效且有變更的 latestQuantity |
| Ingredient | id／recipeId／name／quantity／unit／sortOrder | string／string／string／number／string／number | 建立時必填 | ID 不依名稱，sortOrder 依 Draft 順序從 0 記錄 |
| Recipe Snapshot | completedCreates | 操作鍵對 fingerprint 與 recipeId 的對照 | 舊快照可省略 | 與配方單一鍵寫入，以同操作鍵及內容回放已完成結果 |
| Recipe Snapshot | recipes | (Recipe 或 RecipeIndexEntry)[] | 必填 | Index 相容舊清單資料。Detail 僅接受完整配方，驗證擁有者、原始與最新數量、固定單位、材料 ID、歸屬及排序，舊清單資料不補造 |

## 頁面資料需求

| 頁面或功能流程 | Read | Write | Relation | 驗證紀錄 |
| --- | --- | --- | --- | --- |
| Start | Mock Session | 恢復共用 Session | Session → User | 工作區 Auth 測試 |
| Login | 同 Email 的重發限制 | 建立 OTP Challenge 與驗證中 Email，或社群 Session | Email → Challenge／User | 工作區 Auth 測試 |
| Verify | 驗證中 Email、OTP 與期限 | 重發 Challenge，保存 Session 後標記已使用 | Email → Challenge → User | 工作區 Auth 測試 |
| Recipe Index | Mock Session、使用者的 Recipe 快照 | 無 | User → Recipes | Chromium 驗證隔離、排序、過濾、重整及錯誤重試 |
| Add／材料 Sheet | 使用者快照及記憶體 Draft | 確認儲存時更新單一快照 | Recipe → Ingredients；操作鍵 → Recipe | Chromium 與故障注入驗證 |
| Recipe Detail | 依 User ID、Recipe ID 讀取完整配方及排序 | Navigation Blur 時有條件更新 latestQuantity | Recipe → Ingredients | Chromium 與服務故障注入驗證 |

## 已確認的資料關聯

| 來源實體 | 關聯實體 | 已確認的規則 | 受影響頁面或流程 |
| --- | --- | --- | --- |
| Mock Session | Mock User | 一個 Session 指向一個目前使用者 | Start、Login、Verify、配方 |
| OTP Challenge | Email | 每個 Email 一筆目前請求 | Login、Verify |
| Mock User | Recipe Index Entry | 一位使用者可擁有多筆配方，使用獨立的版本化快照鍵 | Recipe Index |
| Recipe | Ingredient | 一對多，共用快照寫入，留存材料 ID 及排序 | Add／材料 Sheet |

## 尚未確認的需求

| 頁面或功能流程 | 待確認事項 | 確認條件 |
| --- | --- | --- |
| 正式 Auth | 跨 Provider 帳號關聯與正式憑證模型 | Supabase Auth 規格與測試 |

## R04 寫入順序與 R05 注意事項

同一執行環境沿用每位使用者的序列寫入。每個配方只允許目前最新的更新或重試執行下一次寫入，進入佇列後再從最新快照更新單一欄位。Detail 讀取將待寫入的數量與已持久化的 latestQuantity 分開回傳。待寫入數量可作為本次畫面的初始顯示與變更基準，因此未再編輯即離開不會多寫一次。若該操作最終失敗，下次取得焦點會重讀持久化的值。配方已刪除或單位已不同即略過舊更新。失敗通知保留一次重試上限。

R05 變更單位並重設 latestQuantity 時，必須沿用同一寫入佇列，並在重設時使此前的換算操作失效。單位比較可以拒絕不同單位的舊操作，但若更換後又改回原單位，仍須以重設代次或等價機制隔離舊操作。正式 API 的跨裝置一致性另行驗證。

## 重大調整紀錄

| 日期 | 調整內容 | 原因 | 受影響頁面、型別與 Mock Data |
| --- | --- | --- | --- |
| 2026-11-26 | Auth 加入 Mock Session 持久保存 | 驗證重啟後維持登入 | Auth Context、Mock Session 與 Auth 頁面 |
| 2026-11-26 | 驗證 Email 移至記憶體，Challenge 改為一次性使用 | 避免 Email 出現在網址與重複驗證 | Login、Verify、Auth Context、Mock Auth |
