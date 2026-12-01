# Recipe Module Specification｜配方模組規格

- Version: 1.0 — R01 Review
- Phase: Phase 4 — Page Integration
- Branch: `phase-4/page-integration`
- Status: Approved
- Specification: Q1–Q58
- Design Reference: `Recipe.zip`（原指令稱 `Recipe(1).zip`）及對話補充的材料拖曳示意圖

## 01｜Scope
本階段：Index、Add、Detail、Edit、材料 Sheet、材料 CRUD 與排序、即時比例換算、最新數量儲存、配方刪除與復原、Mock API、Loading／Empty／Error、Android／iOS／Web。

不包含正式 Supabase 串接、組織權限、材料主檔、採購盤點整合、版本及換算歷史、永久刪除。

遵循 AGENTS.md、DEV_PLAN.md、ERROR_LOG.md；先做 Native Capability Assessment；重用既有元件、Design Tokens 與原生能力；不逐一將 Figma Frame 轉為 View，不提前建立不必要的 Hook、Context、Service、Repository，不任意新增套件。開發與真機測試並行。

## 02｜Navigation
- 在現有 Recipes Tab 下建立 Recipes Stack，保留 `/recipes`、Auth Guard 與既有 Tabs。第二個 Tab 維持「採購」。
- Index → Add → 儲存成功返回 Index。
- Index → Detail → Edit → 儲存成功或取消返回 Detail。
- 另存新配方成功進入新 Detail，移除舊 Detail／Edit stack，返回時回 Index。
- Add／Edit 重用 Tabs 上層的 Ingredient Bottom Sheet Modal，展開覆蓋 Bottom Tab。
- 全頁錯誤不顯示 NavigationBar／Bottom Tab。
- NavigationBar、Android Back、iOS gesture、Web browser back、離開頁面的 Tab 切換採一致判斷：無變更直接離開；有變更確認 Alert；儲存中禁止離開；Sheet 開啟優先處理 Sheet；Detail 失去 Focus 執行換算儲存判斷。
- Web refresh、關閉分頁及 APP 強制關閉不保證攔截。

## 03｜Index
- NavigationBar 標題「配方」，右側新增入口。
- 每次 Navigation Focus 讀取目前使用者有效配方，排除 Soft Delete，依 createdAt 降冪；編輯不改排序。
- 無資料顯示原設計 Empty State 插圖，保留 NavigationBar／Bottom Tab，不自行新增文字按鈕。
- 有資料重用 ListItem，顯示名稱、右側進入 Detail Icon，點擊進入 Detail。
- 左滑刪除重用既有元件；先確認 Alert，取消無變更，確認呼叫 API；不得宣稱無法復原。成功移除，最後一筆刪除後顯示 Empty State。
- 刪除成功：Android Snackbar（復原）；iOS／Web Alert（復原、確定）。Android Long Duration，遵循平台及無障礙設定，不自建計時器；依 P06 使用原生 Snackbar 佇列。
- 刪除失敗：原配方保留；第一次提供一次重試（Android Snackbar；iOS／Web Alert 取消、重試），第二次僅通知；重新發起刪除重設重試次數。
- 復原成功（P07）：Android／iOS／Web 直接更新 Index，配方依原排序顯示，無額外成功通知。
- 復原：保留 ID、createdAt、材料、排序、關聯，回原排序位置；名稱衝突自動加可用編號，不確認。失敗維持刪除狀態，第一次提供重試，第二次僅通知。

## 04｜Add
- 初始：名稱空白、製成數量 1、單位份、材料空、儲存 Disabled。
- 重用 NavigationBar、Input、Menu、新增材料 Button、ListItem、儲存 Icon。
- 儲存條件：名稱非空白、數量與單位有效、至少一筆材料且全部有效、未儲存中。
- 點擊儲存 → Loading → 名稱重複檢查／必要確認 → 原子性儲存配方及材料 → Index 更新；不額外成功通知。
- 新增時 originalQuantity = 輸入值，latestQuantity = originalQuantity。
- Dirty 比較初始表單，涵蓋名稱、數量、單位、材料新增編輯刪除排序；恢復初始即 clean。有變更離開須確認，取消保留、確認捨棄。

## 05｜Detail
- NavigationBar 配方名稱、返回與編輯 Icon；製成數量 Input、單位文字、材料清單。
- 每次 Focus 讀取原始配方、原始數量、單位、latestQuantity、原始材料與排序；Input 使用 latestQuantity。
- 換算公式：原始材料數量 × 最新製成數量 ÷ 原始製成數量。有效輸入立即換算，不等待 API、不 debounce、不修改原始資料、不使用已四捨五入值再次計算。
- 顯示四捨五入至最多 3 位小數、去尾零；正數若捨入為零顯示 `<0.001`。例：1.23456→1.235；0.0008→0.001；0.0001→`<0.001`。換算結果不受 Input 最大值限制。
- 無效或空白 Input：所有材料數量顯示 `-`，不換算、不儲存，恢復有效即重新換算。
- 僅失去 Navigation Focus 時檢查目前 Input；有效且不同於已儲存值才呼叫 API。返回 Index、進入 Edit、切換 Tab 可觸發；Input Blur、鍵盤、Re-render、Alert／Menu／Sheet、仍在 Detail 的同 Tab 點擊、APP 背景不觸發。強制關閉可遺失未儲存換算值。
- 換算儲存不阻擋離開；第一次失敗背景自動重試一次，第二次通知「單位換算未儲存」，Android Snackbar Long、iOS／Web Alert，無額外操作；通知不依賴 Detail 掛載。
- 重新讀取發現配方被刪除：返回 Index、通知「此配方已被刪除」、Index 重讀、停止新的換算寫入。
- P04：首次進入不存在、已刪除或無權存取的 Recipe ID，自動返回 Index 並移除無效 Detail 路由。Index 取得 Navigation Focus 後重讀，統一通知「無法開啟此配方」。Android 用 Snackbar Long，iOS／Web 用既有單鍵 Alert。無重試或復原操作，不揭露其他使用者資料。服務仍區分 found、missing、forbidden 與 deleted。實際讀取失敗沿用 noAdd 或背景重試。

## 06｜Edit
- 使用 Detail 原始資料建立獨立 Draft，不額外讀取 API，不使用換算後材料或 latestQuantity 作為原始數量。
- P05：尚未取得有效原始配方時，直接進入不存在、已刪除或無權存取的 Edit URL，移除無效 Edit 路由並返回 Index。Index 取得焦點後重讀，統一通知「無法開啟此配方」。Android 用既有 Snackbar Long，iOS／Web 用既有單鍵 Alert。無重試、復原或另存入口，不揭露配方存在狀態或其他使用者資料。資料讀取失敗使用 noAdd，重試直接重讀。已取得有效 Draft 後仍依下列 Save As 規則。
- 儲存需 dirty 且全部有效；恢復原始即 Disabled。
- 成功更新完整配方及材料，保留配方 ID、建立時間，返回 Detail 重讀，不額外成功通知。
- 修改 originalQuantity 但單位不變：保留 latestQuantity（例如原始 4→5、最新 10 維持 10）。單位變更：latestQuantity 重設為編輯後 originalQuantity；舊換算請求不得覆蓋重設值。
- 取消：無變更直接返回，有變更確認；取消離開保留 Draft，確認離開捨棄。
- 儲存發現配方已被其他裝置刪除：停止更新、保留 Draft，Alert 建議文字「此配方已被刪除，是否另存為新配方？」取消停留 Edit、可再編輯／儲存、不修改 DB。確認沿用 Add 驗證與重名規則，新配方 ID、新材料 ID、新建立時間、latestQuantity = originalQuantity，舊配方維持 Soft Delete；成功進入新 Detail，移除舊 Detail／Edit stack。

## 07｜Ingredient Bottom Sheet
- 每次新增開啟：名稱空白、數量 1、單位 g、確認 Disabled；有效才啟用。確認建立獨立 ID、附加至清單底部、關閉 Sheet、更新 Draft，不單獨呼叫 API。
- 編輯重用 Sheet，帶入原資料，同驗證，確認保留 ID／排序位置。
- 允許同名材料，各自獨立 ID，不合併、不提示；採購彙整延後。
- 關閉 Sheet：無變更直接關閉，有變更確認，取消保留、確認捨棄，恢復初始即 clean。
- 左滑刪除直接移除 Draft，不確認、不通知、不復原、不呼叫 API；最後一筆移除停用儲存。
- Add／Edit 拖曳排序：一筆隱藏 Handle，多筆顯示左側 Handle，長按 Handle 拖曳，完成更新 Draft，儲存順序，Detail 依順序顯示。
- **Implementation Prerequisite：已取得補充示意圖。長按左側把手後整列浮起並垂直移動，灰色插入線提示放置位置。進入實作前先評估既有 Gesture Handler／Reanimated，驗證拖曳與左滑、捲動及跨平台操作的相容性。未確認的動畫與邊界行為維持 Pending。此驗證僅影響拖曳功能。**

## 08｜Validation
- 使用者輸入的配方名稱最多 30 字，材料名稱最多 20 字。達輸入上限禁止繼續輸入，不限制中英文、不顯示計數器、trim 前後空白、純空白無效，前後端驗證一致。系統編號不計入配方名稱上限，完整名稱可以超過 30 字。Edit 能載入並保留系統產生的超長名稱；未更動名稱時，不因修改其他欄位或材料而截短或拒絕儲存。手動輸入的括號編號仍計入使用者輸入字數。
- 所有數量 Input（Add／Edit／Sheet／Detail）：最小 0.001，最大 999999.999，最多 3 位小數；空白、零、負數、非數字、超範圍或超小數位皆非有效儲存值。優先原生 Decimal Keyboard。
- 製成與材料單位共用 23 種固定單位，不自訂、不提供適量／少許。

| Group | Menu Label | Display Label |
|---|---|---|
| Quantity | 份、個、顆、片、條、支、包、盒、瓶、模、桶、人、組 | 同左 |
| Weight | 毫克（mg） | mg |
| Weight | 公克（g） | g |
| Weight | 公斤（kg） | kg |
| Weight | 台斤 | 台斤 |
| Weight | 台兩 | 台兩 |
| Volume | 毫升（ml） | ml |
| Volume | 公升（L） | L |
| Volume | 杯（cup） | cup |
| Volume | 大匙（tbsp） | tbsp |
| Volume | 小匙（tsp） | tsp |

Menu 完整名稱，選取欄位、清單及 Detail 使用 Display Label；重用 Menu 群組及分隔線。

## 09｜Data Rules
邏輯需求，非正式 Database Schema：
- Recipe: id, userId, name, originalQuantity, unit, createdAt, deleted state。
- Ingredient: id, recipeId, name, quantity, unit, sortOrder。一對多。
- latestQuantity 獨立於原始數量，依 User ID／Recipe ID 保存最新值、跨裝置取得、不保留歷史。
- 重名檢查：目前使用者有效配方，排除 Soft Delete，Edit 排除自身；trim、英文不分大小寫、內部空白有別、儲存保留大小寫。
- 重名 Alert 取消保留 Draft，確認加可用編號（巴斯克、巴斯克（1）、巴斯克（2）…），全形括號，提示實際編號。Add／Edit／另存適用；復原衝突自動加編號不詢問。系統編號不計入 30 字，不截短原始名稱。
- Soft Delete 保留資料及關聯，排除有效清單及重名檢查，復原保留 ID／建立時間。
- User ID 隔離；正式後端須權限驗證及 RLS，不能僅前端過濾。
- Last Write Wins：原始配方及材料最後成功完整寫入為準；最新數量最後成功有效寫入為準；不欄位合併、不版本衝突 Alert、不版本歷史。配方與材料原子性儲存；同裝置舊請求／重試不得覆蓋新結果。

## 10｜API Behavior
- Mock API 依 User ID 本機持久化配方、材料、排序、Soft Delete 狀態與 latestQuantity。App 重啟、同來源 Web 重新整理與登出再登入後保留資料。配方儲存與 Auth Session 分開管理，登出只清除 Session。本階段不新增套件、不串接 Supabase，跨裝置同步不在範圍。
- 持久化寫入成功後才回報儲存成功。配方與材料的原子性、相同操作重試的 Idempotency，以及持久化讀寫失敗依本節與錯誤流程驗證。
- Mock API 模擬清單／內容讀取、建立／編輯、Soft Delete／復原、重名檢查、最新數量儲存、失敗／逾時／重試／Idempotency。介面及路徑依現有架構。
- Index／Detail 每次 Focus 讀取；Add 不需讀既有配方；Edit 使用 Detail snapshot。
- 首次讀取無資料：內容區中央原生 ActivityIndicator，保留既有 NavigationBar／Bottom Tab，可導航；已有資料背景讀取保留畫面，成功更新。
- Add／Edit 儲存 Loading：NavigationBar 儲存 Icon 換原生 ActivityIndicator，保留表單，禁止欄位／材料操作、重複儲存、返回／取消、Tab、系統返回與手勢。必要重名／另存確認 Alert 必須可操作，避免死鎖；API 完成或逾時解除 Loading。尺寸顏色依現有規範確認，不用 Button Loading。
- 儲存 Timeout 5000 ms，集中設定；超時解除限制進入 noAdd，保留 Draft，不自動重送；正式 API 實測再評估。
- Idempotency Key：每次獨立操作唯一，相同內容重試沿用，已成功回原成功結果、不重複寫入；修改內容用新 Key。Mock 模擬、正式後端保證。逾時不代表後端停止；前次結果未知且修改 Draft 的處理待正式 API 確認。
- 防止舊請求／重試覆蓋新換算值、重新讀取造成畫面回退、舊換算覆蓋單位重設、離開後回應錯誤導向、重複點擊重複寫入。採最小必要實作，不提前建複雜同步框架。

## 11｜Error Handling
- noAdd：新增／編輯／另存失敗，原設計插圖文字及重試入口，無 NavigationBar／Bottom Tab，保留完整 Draft；點重試回原 Add／Edit 恢復欄位、材料及排序，不自動送 API，使用者再點儲存。
- noStart：APP 無法正常啟動或進入主要畫面，原設計插圖文字，無 NavigationBar／Bottom Tab／重試按鈕，提示完全關閉 APP 再開啟；正式觸發條件延後。
- Index／Detail 首次讀取失敗且無既有資料：重用 noAdd 的插圖、文案及重試按鈕，不顯示 NavigationBar／Bottom Tab。點重試直接重新呼叫對應的讀取 API。成功恢復原頁，再次失敗維持錯誤畫面。
- 背景讀取失敗：保留畫面資料，自動重試一次，再失敗通知「資料更新失敗」，無額外重試，不強制離開。

| Operation | Retry |
|---|---|
| 新增／編輯／另存 | 返回表單手動儲存 |
| Index／Detail 首次讀取 | 從全頁錯誤直接手動重讀 |
| 刪除／復原 | 手動一次 |
| 最新數量／背景讀取 | 背景自動一次 |
| noStart | 手動重啟 APP |

## 12｜Platform Behavior
| Operation | Android | iOS／Web |
|---|---|---|
| 刪除確認、重名、未儲存變更 | Alert | Alert |
| 刪除成功 | Snackbar 復原 | Alert 復原／確定 |
| 復原成功（P07） | 無 | 無 |
| 刪除／復原首次失敗 | Snackbar 重試 | Alert 取消／重試 |
| 第二次失敗、資料更新失敗、單位換算未儲存、配方已被刪除、無法開啟此配方 | Snackbar 無額外操作 | Alert 僅必要關閉 |
| 新增／編輯／另存成功 | 無 | 無 |

Android 優先原生 Snackbar Long，遵循無障礙設定，不自行計時。P06 接受 Android 原生佇列，刪除、復原及一般背景通知共用佇列。各通知可操作自己的刪除週期，沒有最新通知優先權。已使用的動作、過期週期或舊帳號的動作不得啟動新的有效寫入。實作前確認 Expo 版本及現有套件。iOS／Web 重用既有 Alert／showAlert，Web 原生按鈕由瀏覽器決定，透過訊息說明確認動作。名稱一般鍵盤、數量 Decimal Keyboard，確認鍵盤與表單／Sheet 操作，保留原生行為。

## 13｜Component Reuse
盤點 NavigationBar、Button、Input、Menu、ListItem、Bottom Sheet、Alert、Icon、原生 ActivityIndicator、Android Snackbar。沿用 Colors、Typography、Spacing、BorderRadius、Shadows，延續 Light Mode Only。共用元件不足先確認 Props 與能力、最小修改、Auth 影響及 Regression Test。不為單頁建立重複 Token。

## 14｜Acceptance Criteria
### Index
- [ ] Empty／List、建立時間降冪、編輯不改排序、Add／Detail 導覽。
- [ ] 左滑、刪除確認取消、Soft Delete、復原原位置、重名復原、失敗重試、最後一筆刪除後 Empty。
- [ ] Android／iOS／Web 復原成功直接更新 Index、回原排序位置，無額外成功通知。
- [ ] Android 多筆連續通知依原生機制排隊，含一般背景通知，動作對應原配方與週期。重複動作、過期週期及登出後的動作無法再次寫入。
### Add
- [ ] 初始值、名稱／數量／單位／材料驗證、材料操作、重名確認取消、成功返回 Index 無額外通知、Dirty guard。
### Detail
- [ ] 原始資料、latestQuantity 初始值、即時換算、無效顯示 `-`、小數與極小數、原始值不變。
- [ ] Navigation Blur 才儲存，Input Blur 不儲存，無變更或無效不寫入，背景重試及通知，刪除後返回 Index。
### Edit
- [ ] 原始 snapshot、非換算值、dirty 且 valid 才可儲存、還原 Disabled、成功返回 Detail。
- [ ] 原始數量改變保留 latestQuantity、單位改變重設、重名排除自身、被刪除可另存、取消保留 Draft、另存新 Detail 與正確 Stack。
### Ingredient
- [ ] 新增預設、編輯帶入、驗證、重名允許、附加底部、編輯保留順序、左滑刪除、最後一筆停用儲存、Sheet dirty guard、拖曳及排序持久化。
### API／Error
- [ ] 首次 Loading、背景保留、首次錯誤、背景重試一次、儲存鎖定操作及離開、5 秒 Timeout。
- [ ] 首次讀取失敗重用 noAdd 視覺，無 NavigationBar／Bottom Tab。點重試直接讀取，成功回原頁，失敗留在錯誤畫面。
- [ ] 儲存失敗的 noAdd 恢復完整 Draft、不自動重送。相同操作不重複建立、舊請求不覆蓋新資料、配方與材料原子性。
- [ ] App 重啟、Web 重新整理、登出再登入後保留資料，User ID 隔離。重名編號不截短，Edit 保留系統產生的超長名稱。
### Platform／Regression
- [ ] Android Back、iOS gesture、Web back、Snackbar、Alert、Decimal Keyboard、Sheet 鍵盤、Tab，及系統淺色／深色偏好下 App 皆維持 Light Mode。
- [ ] TypeScript、ESLint、Expo Web Build、Auth、Navigation、共用元件、ERROR_LOG 回歸。
- [ ] 未執行真機測試記錄 PENDING_TESTS，不標記通過。

## 15｜Deferred Items / Pending Decisions
正式 API：Supabase Schema、PostgreSQL Transaction、RLS、正式 Idempotency、跨裝置並行重名及寫入順序、未知儲存結果確認、永久清理政策、Timeout 實測、啟動失敗觸發。

後續產品：組織權限、跨模組引用、材料主檔、採購彙整、盤點。

開發前待確認：
- 拖曳圖已取得。手勢協調、鍵盤／輔助操作及未指定的拖曳細節仍待驗證或確認。
- 現有 Alert、Snackbar、NavigationBar Loading 能力。
- 原始設計與最新定案不同時，產品行為以最新定案為準，視覺仍核對設計。

原圖負責版面、構圖與素材參考，功能行為依最新已定案的本規格。已核對工作分支及設計圖，產品待決事項維持 Pending。逐圖對照、技術評估及後續任務見 [R01 Review Report](./RECIPE_R01_REVIEW.md)。
