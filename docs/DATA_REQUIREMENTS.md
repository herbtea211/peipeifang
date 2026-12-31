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
| Recipe | originalQuantity／latestQuantity／unit | number／number／string | 建立時必填 | 初始兩份量相同，完整讀取驗證兩個數量與固定單位。Detail 在可控離開意圖前確認有效新份量的寫入 |
| Ingredient | id／recipeId／name／quantity／unit／sortOrder | string／string／string／number／string／number | 建立時必填 | ID 不依名稱，sortOrder 依 Draft 順序從 0 記錄 |
| Recipe Snapshot | completedCreates | 操作鍵對 fingerprint、recipeId 及選填 sourceId 的對照 | 舊快照可省略 | 與配方單一鍵寫入。新紀錄以 null 表示 Create、有來源 ID 表示 Save As；舊紀錄可依原規則回放 |
| Recipe Snapshot | completedUpdates | 操作鍵對 fingerprint 與 recipeId 的對照 | 舊快照可省略 | 與更新後的配方一起寫入。已完成操作回放成功且不重寫資料 |
| Recipe Index Entry | deletionRevision | number | 舊快照預設 0 | 每次成功刪除或復原遞增，限制動作作用於原週期 |
| Recipe Snapshot | completedDeletions | 操作鍵對配方 ID、動作及起始代次的對照 | 舊快照可省略 | 和配方狀態一併保存，已完成動作不再次寫入 |
| Recipe Snapshot | completedQuantities | 操作鍵對配方 ID、單位、份量代次及數量的對照 | 舊快照可省略 | 與份量更新一起保存。同鍵回放只證明該次操作曾成功 |
| Recipe | quantityRevision | number | 舊快照預設 0 | 製成單位變更或軟刪除成功時，在同一寫入內遞增 |
| Recipe Snapshot | recipes | (Recipe 或 RecipeIndexEntry)[] | 必填 | 儲存層相容舊清單資料。P1-03 Index 正常讀取僅發布該帳號全部有效完整配方；缺欄位走讀取失敗。完整驗證涵蓋擁有者、原始與最新數量、固定單位、材料 ID、歸屬及排序 |

P1-03 Index、Detail、Edit 共用單一 Session 的已驗證完整配方；有效空清單與尚未讀取分開。新增和一般編輯寫入的原呼叫明確成功時回傳實際儲存的完整配方，可直接更新有效共用清單。冪等回放與唯讀收據只證明歷史成功，須依既有結果確認流程取得目前有效資料。

採購測試資料依 Mock Session 帳號分開保存。每份清單保存識別、名稱、建立日期、原料數量與勾選狀態，以及生成時選定的成品與目標數量。生成後保存當下數量，後續改名和勾選各只更新對應欄位。多成品草稿以配方 ID 分別保存選擇數量，無同名原料時可生成；同名原料彙整契約待定案。 BUG-020 刪除與復原使用同一帳號、清單 ID 與刪除操作識別。清單及操作收據一起持久化，刪除僅從有效清單隱藏，復原沿用原資料及順序。舊清單陣列仍可讀取，結果不明只能依原識別查詢。

## 頁面資料需求

| 頁面或功能流程 | Read | Write | Relation | 驗證紀錄 |
| --- | --- | --- | --- | --- |
| Start | Mock Session | 恢復共用 Session | Session → User | 工作區 Auth 測試 |
| Login | 同 Email 的重發限制 | 建立 OTP Challenge 與驗證中 Email，或社群 Session | Email → Challenge／User | 工作區 Auth 測試 |
| Verify | 驗證中 Email、OTP 與期限 | 重發 Challenge，保存 Session 後標記已使用 | Email → Challenge → User | 工作區 Auth 測試 |
| Recipe Index | Mock Session、使用者的 Recipe 快照 | 確認刪除或操作復原時更新快照 | User → Recipes | Chromium 驗證隔離、排序、過濾、重整及錯誤重試 |
| Add／材料 Sheet | 使用者快照及記憶體 Draft | 確認儲存時更新單一快照 | Recipe → Ingredients；操作鍵 → Recipe | Chromium 與故障注入驗證 |
| Edit／另存 | 共用完整原始配方；直達或缺漏時依使用者及配方 ID 例外讀取 | 確認儲存後整筆更新或建立新記錄 | Recipe → Ingredients；操作鍵 → Recipe | Chromium 核對正常入口；寫入與例外另驗 |
| Recipe Detail | 依 Recipe ID 使用共用完整配方及排序；直達或缺漏時依 User ID、Recipe ID 例外讀取 | 可控離開意圖前以唯一識別有條件更新 latestQuantity 及收據 | Recipe → Ingredients；份量操作鍵 → Recipe | Chromium 與服務故障注入驗證 |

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

## Detail 與 Edit 寫入順序

以下為 R06 結案時的 Mock 實作基準。R07 的目標行為見下方「R07 目標資料操作契約」。

同一執行環境沿用每位使用者的序列寫入。每個配方只允許目前最新的更新或重試執行下一次寫入，進入佇列後再從最新快照更新單一欄位。Detail 讀取將待寫入的數量與已持久化的 latestQuantity 分開回傳。待寫入數量可作為本次畫面的初始顯示與變更基準，因此未再編輯即離開不會多寫一次。若該操作最終失敗，下次取得焦點會重讀持久化的值。配方已刪除或單位已不同即略過舊更新。失敗通知保留一次重試上限。

R05 在同一寫入佇列內比對最新單位。單位不變就保留當時的 latestQuantity，單位變更才原子重設數量並遞增 quantityRevision。持久化成功後，使舊代次的 pending 操作及讀取失效。換算操作必須同時符合目前配方單位和代次，單位改回原值也無法重放舊操作。取消或寫入失敗不遞增代次。正式 API 的跨裝置一致性另行驗證。

Edit 保留原配方 ID、createdAt 及既有材料 ID，更新操作以獨立冪等紀錄保存。另存會產生新配方及材料 ID，初始 latestQuantity 等於 originalQuantity，保留原配方的 Soft Delete 狀態。兩種操作的舊成功回放均不覆蓋後來的資料。主動取消另存或另存重名確認會丟棄未送出的操作授權，下次儲存重新讀取原配方狀態。API 失敗或逾時仍保留相同內容的操作鍵。

## Delete／Restore 寫入順序

Delete 和 Restore 在每位使用者的序列佇列內重讀快照並核對擁有者、狀態、週期及操作鍵。操作紀錄、代次與新資料以同一次 AsyncStorage 快照寫入保存。刪除保留材料、ID、建立時間與數量；復原保留原建立時間，以最新有效名稱集合決定是否加尾碼。手動重試沿用原鍵；已完成的動作只在仍相符的週期回報當前資料。

刪除成功後提高 quantityRevision，復原保留遞增後的版本及最新數量。待寫入值、進行中的讀取與舊 Detail 請求因此無法在復原後覆蓋資料。換算與刪除依同一佇列順序執行。正式 API 仍需驗證交易、權限、冪等及跨裝置一致性。

## R07 資料一致性稽核

- 建立、更新、換算、刪除與復原寫入均使用每位 User ID 的既有佇列，並在佇列內重讀快照。配方、材料歸屬與操作紀錄以同一次快照寫入保存。已完成的建立、更新及刪除週期操作可辨識回放，已完成的舊操作不改寫較新資料。
- 換算寫入在服務層同時檢查製成單位與 `quantityRevision`。Detail 的背景讀取仍可能保留舊輸入、更新寫入所用版本，導致服務收到外觀上有效的新版本請求。ERR-014 已重現，已定案依 P08／P09 封閉讀取窗口，並依 P10 保護離開前寫入；待實作驗證。
- 既有一致性範圍限於同一應用程式執行環境；正式 API 的交易與跨裝置一致性仍待後續開發驗證。

## R07 資料操作契約

- 資料及 Auth 操作從觸發與同步鎖定開始，等待回應並驗證結果，完成資料、畫面及目的頁交接，確認一致後解鎖；狀態與 Loading 呈現分開。
- Mock 已有同一快照的 completedCreates、completedUpdates、completedDeletions 和依 User ID 的寫入序列。換算已有單位與 quantityRevision 驗證，Delete／Restore 有 deletionRevision。R07-2 新增 Mock Session 結果確認，R07-3 新增份量操作識別與對應收據。
- P12／P17：每次呼叫或重試 5 秒。歷史成功與當前有效性分開判定；寫入達到門檻或查無紀錄仍可能 Unknown。以原操作鍵或可靠識別確認，查詢逾時維持 Unknown。Unknown 期間保留原鍵及原參數，只確認結果；確認失敗才進入適用的失敗流程，失效操作不得套用舊結果。
- P18／P19：App 執行期間資料與 Auth 皆維持結果未知時的鎖。Session 鍵與配方快照分離；清除舊 Session 的 UI 意圖，保留原帳號已送出的寫入及既有冪等紀錄。重啟正常讀取最新資料，接受原寫入結果未知時重做可能造成重複資料的風險。
- 正式 Supabase 須評估交易內保存資料與操作紀錄、使用者範圍的唯一操作鍵與 RLS、同鍵內容核對、結果查詢及跨裝置並行。正式 Auth 的確認能力待串接驗證。

R07-2 核准方案：保留原 Promise，另以寫入佇列外的唯讀查詢依原操作識別取得結果證據。既有配方完成紀錄與對應寫入於同次快照保存；新增的成功證據亦須與資料一起保存。查無紀錄或查詢逾時維持 Unknown，晚回應與查詢僅允許一次有效續行。P24 將 Session 成功讀取後的有效／無效判定與讀取失敗分開；P25 僅定義結果確認入口及等待呈現，未決操作不跨重啟保存。P25-A 要求提示期間暫存可靠終局，確認後直接使用，避免再查及重複續行。Web Confirm 回傳 false 時保留原操作識別及鎖。換算證據依 P27 由 R07-3 補齊，見下文。Auth 已採版本化 Session 與原 Attempt ID，保存恢復依 P29 留待正式 Auth 整合。P30 提示入口不改變資料證據契約。

Step 3 的 `readRecipeResult` 直接讀取原帳號快照，依操作類型及原識別比對成功紀錄，不經寫入序列。Delete／Restore 比對起始代次與動作，回傳歷史完成代次。舊 Create 紀錄缺少來源欄位，無法證明是 Create 或 Save As，精確結果查詢維持 Unknown，既有冪等回放仍可用。查詢只回成功收據或 Unknown，儲存讀取錯誤由等待端獨立處理；現有快照沒有可靠的終局失敗證據。成功收據不包含可套用到 UI 的快照。

Step 4 Service 稽核：兩個 Prepare 僅讀取，同鍵回放可由已完成紀錄回傳。Create／Update 寫入的原 Promise 若成功回傳，可用其成功結果；Update 回傳 deleted 表示該次沒有更新。明確的 Draft／來源／編輯目標驗證拒絕與核准名稱已不可用，使用 RecipeWriteNotStartedError，表示本次呼叫在嘗試保存前結束。其餘例外保持原樣；AsyncStorage 拒絕、Timeout 或查詢失敗不可推定未提交。唯讀收據仍只證明歷史成功。Create／Save As 的新紀錄回放與查詢均核對原來源；舊紀錄維持相容回放，精確來源查詢仍為 Unknown。Recipe Form 固定原 User ID 與操作識別，只使用成功收據確認終局，不套用歷史資料。目的資料確認失敗只重讀；確認回合與來源鎖維持到必要處理完成。收據依賴配方仍在快照中的限制維持 Accepted Risk，正式永久清理政策另行處理。

Step 5：刪除／復原區分已寫入／同鍵有效回放、已成功但目前週期已變更，以及本次未執行。最後一類只在原 Promise 回傳未執行後發起的唯讀查詢中，同帳號配方與完整刪除／復原版本紀錄可驗證且原鍵不存在，才判定失敗。較早查詢的缺席結果維持 Unknown。缺漏歷史、識別不符、所有權不明、讀取逾時或拒絕皆維持 Unknown。收據只提供原識別及完成代次，Index 仍須依 P23 確認目前資料。舊快照無須遷移。
R07-3：Detail 在可控離開意圖確認有效新份量，無效或等價的畫面輸入不發出寫入。份量服務以 User ID、配方、單位及 Quantity Revision 保護資料，並以每次唯一 Operation Key 識別原操作。成功資料與收據同一 AsyncStorage 快照保存；服務接受同值操作時仍能保存該次收據。相符同鍵回放只證明歷史成功。可靠的未開始結果可證明未提交；單純查無收據、讀寫錯誤或逾時不足以判定失敗。證據衝突維持 Unknown，使用原識別唯讀確認。歷史失焦觸發不適用現行 Detail。

R07-4：通知排隊後於執行前重驗同 Session、識別及刪除週期。背景讀取恢復只重讀，Unknown 以原鍵查核。P28-A 於清單就緒後補讀復原資格；已失效或無法確認時略過通知。

Step 6：Startup 透過共用讀取輪次讀取既有 Mock Session。可讀但不存在／格式無效的資料為無有效 Session；AsyncStorage 讀取失敗或逾時不提供登入狀態證據。新寫入以 `{ version: 1, attemptId, session }` 單筆保存；舊格式只支援 Startup。結果確認直接讀取原儲存鍵，核對 Attempt ID、有效 Session 及原操作所有權，不等待寫入佇列。保存、登出及失效清理在同一 JS runtime 序列執行，失效清理僅移除自己的記錄。AsyncStorage 無跨 runtime CAS，查無紀錄或讀寫拒絕不能證明失敗。Mock OTP 請求與重發是同步記憶體操作，正式發送或重發的未知結果契約待正式 Auth 評估。

P23：Mock Snapshot 的請求代次與回應數是畫面端的競態訊號，與資料庫版本分開。來源不明確時重讀；讀取失敗與既有成功寫入分別處理。正式 Supabase 仍須以可靠的資料版本或確認讀取避免舊資料覆蓋，跨裝置及跨分頁交易同步不在 R07-1 範圍。

## 重大調整紀錄

| 日期 | 調整內容 | 原因 | 受影響頁面、型別與 Mock Data |
| --- | --- | --- | --- |
| 2026-11-26 | Auth 加入 Mock Session 持久保存 | 驗證重啟後維持登入 | Auth Context、Mock Session 與 Auth 頁面 |
| 2026-11-26 | 驗證 Email 移至記憶體，Challenge 改為一次性使用 | 避免 Email 出現在網址與重複驗證 | Login、Verify、Auth Context、Mock Auth |
