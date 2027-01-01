# 配配方｜開發計畫

## 1. 開發目標

開發「配配方」Recipe Management Application，讓廚師能夠在工作現場快速查詢、管理及使用配方。

技術架構：
- Frontend：React Native + Expo + TypeScript
- Backend：Supabase（後期導入）
- Product Analytics：PostHog（後期導入）
- Version Control：GitHub
- Cloud Development：GitHub Codespaces

目標平台：
- iOS
- Android
- Web（開發及測試用途）

## 2. 開發原則

1. 先完成前端頁面與操作流程，再導入後端。
2. 前期使用 Mock Data（假資料），不連接 Supabase。
3. 試用階段的 Mock 資料保存依模組規格。Recipe 的配方資料須在 App 重啟與 Web 重新整理後保留。
4. 所有資料存取應集中管理，避免頁面直接依賴資料庫。
5. 程式碼中必須標示未來需要呼叫資料庫及接收資料的位置。
6. 優先完成可操作的產品，再進行多人測試。
7. 試用確認後，才正式建立 Supabase 並串接資料。

## 3. 開發順序

### Phase 1｜專案基礎架構

- 建立專案目錄。
- 定義檔案與資料夾命名規範。
- 確認程式碼組織方式。

目錄、命名與程式碼組織規範見 [PROJECT_STRUCTURE.md](./PROJECT_STRUCTURE.md)。

### Phase 2｜Design Tokens

建立設計系統基礎規範：

- Colors
- Typography
- Spacing
- Border Radius
- Shadows

### Phase 3｜頁面骨架與頁面整合

#### 頁面骨架（已完成）

- 依照 Figma 設計建立頁面。
- 完成頁面版面配置。
- 建立頁面之間的導覽流程。
- 先以畫面呈現為主要目標。

#### Page Integration（共用組件完成後進入）

採用 **UI First**，逐步開發、逐步發現、持續整合，最後以驗證後的核心頁面與操作流程定案資料需求。每次只定義當前功能需要的資料，頁面開發前無須先完成所有 Data Model 或 Database Schema。

每個頁面或功能流程先進行下方固定開發流程的前置檢查，再依序執行：

1. 確認頁面設計及操作規格。
2. 確認頁面所需的資料，涵蓋 **Read**（讀取哪些資料）、**Write**（新增、修改或刪除哪些資料）與 **Relation**（和其他頁面或資料實體的關聯）。
3. 建立或擴充目前需要的 TypeScript Types 與共用 Mock Data。
4. 優先沿用已完成的共用組件與 Design Tokens，完成頁面整合。
5. 實作頁面操作與資料讀寫。
6. 驗證當前功能及既有頁面的資料一致性。
7. 更新 [資料需求](./DATA_REQUIREMENTS.md) 與開發進度，檢查並視需要更新 Error Log。
8. 進行 Code Review。
9. 依該任務的提交與推送指示執行 Commit & Push。
10. 進入下一個頁面或功能流程。

共用 Mock Data 維持單一資料來源。涉及同一筆資料的頁面應同步反映變更。新頁面揭露新需求時，可以同輪調整既有型別、Mock Data 和受影響頁面，並同步更新文件與驗證相關流程。每輪都完成必要的資料整合。

延續既有 Mock Data 規範。資料由 Mock 模擬讀寫，持久化需求以模組規格為準。Recipe 依 User ID 持久化，與 Auth Session 分開管理。Hook、Context、Service、Repository 與 API 層按實際需要加入。此階段不串接 Supabase，也不定案正式 Database Schema。核心頁面及操作流程完成並驗證後，以資料需求紀錄作為後續 Schema 設計依據，依 Phase 9 的試用確認條件進入後端階段。

沿用 Native First、Reuse First、Minimal Implementation、No Overengineering、Single Responsibility 和 Necessary Only。共用組件的調整以當前頁面實際需求為限。

#### Auth｜模擬登入

已確認 Google Login、Apple Login、Email OTP、Persistent Session 與合併的 Login／Register 流程。Page Integration 期間各登入方式皆以 Mock Auth 驗證登入、登出、登入狀態恢復及頁面跳轉，並依頁面開發逐步確認 Auth 資料模型。本階段不串接正式服務、不寄送 OTP，也不申請付費服務或 Apple Developer Program。詳見 [Auth 規格](./AUTH_SPEC.md)。

- 登入模組整合 Start、Login、Verify、Mock Session 與 Protected Routes。正式串接與驗證仍依 Auth 上線清單。
- Auth Code Review 將驗證 Email 移至 Auth Context，Challenge 在 Session 保存成功後消耗，並加入登出防重複操作。
- 配方頁登出按鈕為暫時測試入口。正式開發配方頁時移除，待正式登出位置確認後再整合。
- Start 保留原生不定進度 ActivityIndicator，與設計稿水平 Progress Bar 的差異待 UI 驗收。
- Auth UI 第一輪調整 Login 文案與按鈕置中、共用 Input 聚焦回饋及 Verify 游標格提示。原生鍵盤待實機驗收。
- Auth UI-06 已加入隱藏原生 OTP 文字的修正方案，Android Expo Go 驗收仍待完成。詳見 [ERR-008](./ERROR_LOG.md#err-008android-otp-文字重疊)。

#### P1-01／P1-02｜Startup 與 Mock Auth 收尾

- Startup 共用開啟畫面的底色與插圖，React 版面及插圖載入結束後才放行 Splash。Session 啟動讀取保留每次 5 秒、自動重試一次及錯誤時手動重試。
- Mock Auth 已接入點擊時 Email 格式驗證、全畫面 Loading、原操作 3 秒及最多兩次各 2 秒的唯讀確認。終止 Unknown 停止介面續行並保留原寫入可能結果。原生及正式 Session 恢復仍待驗收。
- 本輪 Chromium 補驗 Startup 手動恢復、返回 Login 保留 Email、OTP 重發重啟倒數且不寫 Session，以及終止 Unknown 後重新載入已持久化 Mock Session。原生驗收及 P29 Release Blocker 保留。

#### P1-03／P1-04｜Recipe Index 與 Add 迭代

- P1-03 已實作完整清單共用讀取、局部重試、原生下拉更新、空清單提示及 FlatList 尾標。獨立 Chromium 通過無效回應重試、正常 Detail／Edit 零額外讀取及長短清單尾標。原生手勢與返回位置待驗，R10 資料端及 Web 登出確認待產品定案。
- P1-04 已實作數量欄位限制、草稿捨棄提示、同名確認及新增儲存呈現。獨立 Chromium 通過數量欄位、取消同名不寫入及成功回清單且零額外讀取。原生互動待驗，R05-06 維持待決策。
- 長清單獨立 Chromium 回歸使用 40 筆配方。Detail 返回及切換 Tab 均保留 1264 px，合計僅一次初始讀取。新增成功則由 1264 px 回到 0 px 並顯示新配方，僅增加寫入交易本身的一次讀取。

#### P1-05／P1-06｜Recipe Detail 與 Edit 迭代

- P1-05 獨立 Chromium 補驗即時換算、無效輸入、失焦不寫入，以及有效份量在頁內返回前保存，重進後沿用已保存值。
- P1-06 一般 Edit 成功直接以完整回應更新共用資料，返回後 Detail 與 Index 使用同一結果。明確失敗保留草稿並顯示 Toast。直達、未確認結果及重播仍受既有防護約束。iOS／Android 真機驗收待執行。
- 獨立 Chromium 驗證同單位保留最新份量 3，改單位後重設為編輯後原始份量 2。兩種成功情境的儲存紀錄皆為兩次寫入前讀取、一次寫入、零次寫入後讀取。明確拒絕時停留在 Edit 保留草稿，已儲存資料未變更。

#### P1-07／P1-08｜刪除、復原與跨功能操作

- 前景原生清單的復原只在完整成功回應及清單代次均有效時直接更新。刪除、Web、背景與歷史結果保留目前資料確認。自動測試涵蓋晚到回應、重播、不完整資料、FIFO 等待與跨 Session 失效。iOS／Android 實機維持 Not Verified。
- 獨立 Chromium 驗證取消刪除不寫入、等待刪除時封鎖採購 Tab、Web 復原保留在確認讀取期間出現的新配方，以及從復原後的清單開啟 Detail 不額外讀取。

#### P1 剩餘問題

- P29 故障注入再次重現永久寫入阻塞登出及後續寫入，以及清理失敗後新執行環境讀到失效 Session。原定正式 Auth 驗收及 Release Blocker 保留。
- R05-06 的新增晚到回應改為讀取目前配方清單。Chromium 注入延遲回應及同時更新，確認僅一筆寫入並顯示最新配方。Unknown 的等待、輪次及終止行為仍待定案。
- R10 已接上原生配方／採購清單登出入口、原生確認、取消、成功返回登入與明確失敗提示。Mock 清除沿用既有寫入佇列，無法確認結果時維持鎖定且不重送。結果不明的終止與恢復、Web 確認及原生實機驗收仍待處理。

#### P1｜採購旅程

- PO 將採購正式納入 P1。12/21 流程及圖稿作為驗收依據，沿用配方資料、導覽與登出防護。
- 本輪範圍為清單、多成品各自獨立的草稿數量、草稿捨棄、清單生成、詳情、勾選及改名。多成品同名原料的彙整規則待定案。寫入結果不明依 P12 維持鎖定，提供同一操作的唯讀確認，直到比對到已保存的清單。生成明確失敗時，以 12/21 插圖全屏顯示返回清單及重試。BUG-016 採購成品數量使用 Dialog 雙滾輪，整數 0–999 與小數 0–9，0.0 不可確認。原生快速捲動及實機畫面仍待驗證。

#### Recipe｜Phase 4 Page Integration

延續既有 UI First 循環。產品規格見 [RECIPE_SPEC.md](./RECIPE_SPEC.md)，逐圖對照、R01 評估及各任務的依賴、驗收、回歸與真機測試見 [R01 Review Report](./RECIPE_R01_REVIEW.md)。

| 任務 | 交付 | 狀態 |
| --- | --- | --- |
| R01 | 規格、設計對照、架構與平台能力盤點 | Completed |
| R02 | Index 清單與空狀態 | Completed |
| R03 | Add 與材料 Sheet | Completed |
| R04 | Detail 與即時換算 | Completed |
| R05 | Edit 與另存 | Completed |
| R06 | 刪除、復原與平台通知 | Completed |
| R07 | 全頁錯誤與資料一致性整合 | R07-1、R07-2 Completed；R07-3 核心流程完成，保留 Web Forward 已知限制；R07-4 核心通過獨立軟體驗證，原生實機待驗 |
| R08 | 整合與跨平台回歸 | 核心流程已通過獨立 Chromium 整合回歸，原生實機待驗 |

R02～R06 各自驗證基礎錯誤處理與資料正確性。R07 集中驗證跨流程例外。每個任務單獨 Review，依指示提交，與 Codespaces／Expo Go 真機驗收並行。沿用既有 Light Mode Only。R02 已在現有 Recipes Tab 下建立 Recipes Stack，保留 `/recipes`、Auth Guard 與「採購」Tab。

##### R07 內部實作與 Review 順序

| 階段 | 決策 | 依賴及驗收 |
| --- | --- | --- |
| R07-1 Loading Pattern 與頁面讀取（Completed） | P08、P09、P14、P23；P16／P17 的頁面讀取部分 | 沿用既有讀取代次。每次讀取或重試採 5 秒門檻，每輪最多兩次，手動重試開新一輪。驗收讀取逾時、晚回應失效、手動重試、Skeleton 與操作鎖、ERR-014、noAdd、P04／P05 與 F04 快照競態。 |
| R07-2 API 結果確認（Completed） | P12、P16～P19 中其餘的資料操作及 Auth 規格、P24、P25 | 獨立計時，原 Promise 加寫入佇列外的唯讀同鍵紀錄。驗收單次續行、P23 快照有效性、Startup 讀取輪次、Auth 隔離、正常重啟及 Native Alert／Spinner。 |
| R07-3 導覽攔截與離開前儲存 | P10、P11、P15、P20、P27 | 依賴 R07-1 就緒條件及 R07-2 結果分類；驗收單次續行、失敗選擇、無效輸入及 URL 一致，以及 Quantity 唯一操作識別、成功／失敗證據、寫入與收據同次保存、相同值契約、版本分工、Unknown 鎖及導覽交接。 |
| R07-4 操作佇列與跨頁鎖定 | P13、P21、P22、P28 | 依賴前述操作完成與交接訊號；驗收 FIFO、Session 隔離、錯誤操作避免死鎖、Sheet 互動與 Android Snackbar。 |

R07-3 保留 P20 的 Expo Router 已知限制。Chromium 同文件歷史仍保存目的頁時，Browser Forward 可能保留 Detail 路由而略過離開前儲存。Product Owner 已確認此情境待重驗，不阻擋核心流程結案或啟動 R07-4。同 URL 重新掛載原型未採用。

R07-4 涵蓋 Index 與跨頁通知動作入列、FIFO、執行前重驗，以及 P25-G 的背景結果確認與讀取恢復。獨立 Chromium 回歸透過注入通知入口驗證 Sheet、寫入與目的頁就緒前等待、FIFO、重複動作與 Session 切換。

R07-4 同配方重試刪除（P28-A）已通過獨立 Chromium 故障注入。涵蓋確認前保持原頁、確認後等清單就緒、第二次確定失敗保留草稿、原鍵唯讀確認、切換 Session 失效，以及目的頁讀取期間外部復原和發布前讀取失敗均略過通知。TypeScript、Android／iOS Expo export 通過。同版實機 Snackbar、返回手勢、焦點及讀屏列入 R08。

R07-1 包含頁面讀取及 Index P23／F04 的確認讀取。寫入結果確認與 Auth Timeout 留在 R07-2，Detail 離開前儲存留在 R07-3，完整資料操作佇列留在 R07-4。R07-2 沿用已有設定，避免重複設定 Timeout 或建立不必要的共用架構。

R07-2 Completed。Step 1～8 均為 Review Passed，共用架構已核准。Step 1 Shared API Logic 已通過 Review。Step 2 Shared Data Read 已通過 Review（F01 Accepted Risk，F02／F03 Resolved）。Step 3 Mock Result Evidence 已通過 Review（附 F01／F02 查核，F03 Accepted Risk）。Step 4 Recipe Form Review Passed，F01 Resolved、F02 依 P26 Accepted Risk、F03 Deferred Verification（R07-3 交接；R08 原生返回、手勢與精準時序）。Step 5 Delete／Restore Index Review Passed，F01～F03、F05～F06 Resolved；F04 依 P27 移至 R07-3。Android／iOS 待驗證。Step 6 Review Passed。Startup 已通過 Review；F01、F02、F04 維持 Resolved，F03 依 [P29](./AUTH_SPEC.md#p29session-儲存恢復) 為 Deferred。原生實機與跨 JS runtime 待驗證。Step 7 Review Passed（F01、F02 Resolved；Native Deferred Verification）。F01 依 P30 在 Native 進入 Unknown 時同步開放頁內確認與原生提示，每輪僅呈現一次。F02 參數傳遞及查詢時機維持原行為；Web 各備援入口沿用原規格。原生真機驗收列入 R08；Step 8 Review Passed（Node 故障注入、Chromium 整合與建置已驗證；原生真機仍留 R08）。其他操作的結果確認留在後續步驟。依序驗收單次 API 等待與讀取輪次、Mock 結果證據、表單與刪除／復原、Auth Startup／Login／Verification、P25 原生提示整合及故障注入回歸。平台差異或新增 UI 先確認。R07-3 沿用 R07-1 就緒條件與 R07-2 結果分類，包含 P27 換算證據、離開前儲存及導覽交接。

R07-1 已通過最終 Code Review，包含 F04／P23 修正及既有環境回歸。Chromium、Node 逆序注入、Expo Web Build 與 Android Metro Export 均通過。F01 已排除，F02 留待 R08，F03 由 R07-4 處理，F04 修正與 Review 通過，F05 為非阻斷性建議，F06 留待 R07-3 驗證。

各階段獨立 Review。R01～R08 Recipe Page Integration 已經產品顧問審查及 PO 核准，於 2026-12-12 標記為 **Conditional Closure（條件式結案）**。驗收基準為 [d4dd1dae3bc16d1306e966849101109494ea0ad0](https://github.com/herbtea211/peipeifang/commit/d4dd1dae3bc16d1306e966849101109494ea0ad0)。既有 Accepted Risk、Deferred Verification、Not Verified 與 Release Blocker 均保留。見 [正式結案報告](https://chatgpt.com/space/page_91484c0ae4fc81918e2b71c000461d18)。R08 已驗證核心 Chromium 流程，Android／iOS 原生實機維持 Not Verified，依決策延至本輪產品開發改善後。

P20 Web Forward 為 Accepted Risk，延至 P1-05；once Focus 及共用讀取機制延至 P1-06。Detail → Edit 額外讀取已確認為規格與實作差異，一併納入 P1-06 檢討，本階段不修改實作。P26／P27 Mock 證據限制保留，正式資料層留 Supabase 階段。P29 F03-A／B 保留正式上架 Release Blocker，依 P1-02 與正式 Auth 階段驗證。noStart 與正式採購延後，只維護採購測試頁的相關回歸。

##### Recipe Module Review 與 UI/UX Refinement

- 先完成 R01～R08，由使用者完整試用後統一進行 UI/UX Refinement。視覺差異、間距、尺寸及非阻斷性的操作體驗問題先記錄，留待該階段處理。
- 功能規格錯誤、資料正確性問題及阻礙後續開發的架構問題，在當前階段修正。尚未執行的原生平台驗證維持待測。
- 完整試用時驗證長材料清單的拖曳與捲動體驗。R04 實作完整配方讀取時，確認 RecipeSnapshot 的型別及對完整配方資料的驗證。

### Phase 4｜建立 UI Components

從已建立的頁面中整理重複使用的 UI 元素：

- Buttons
- Input Fields
- Cards
- Navigation
- Dialogs
- 其他共用元件

避免過早抽象化元件，應根據實際頁面需求建立。

#### List Component

- ListItem 與 ListGroup 已實作。公開介面、群組協調及滑動刪除見 [List 規格](./LIST_SPEC.md)。
- List 專項 Code Review 已完成。修正父層移除 onDelete 後仍殘留展開狀態的問題。
- 已執行 TypeScript、Expo flat config ESLint、Expo Web 建置，以及 Chromium 版面、手勢、鍵盤和路由回歸。
- iOS／Android、實際螢幕閱讀器、Safari、Firefox 與實機行動瀏覽器仍待驗證。見 [待實測清單](./PENDING_TESTS.md)。

#### Menu Component

- Menu 本體已實作，Explore 提供單列、群組與操作狀態展示。見 [Menu 規格](./MENU_SPEC.md)。
- Menu Code Review 決議已實作，Chromium 已複驗鍵盤焦點、停用回呼及 DOM／Accessibility Tree。
- Button 整合及跨平台驗證留待後續。見 [待實測清單](./PENDING_TESTS.md)。

#### Alert — Reuse Native API

- 共用 `showAlert()` 已實作，Code Review 通過並維持現有行為。見 [Alert 規格](./ALERT_SPEC.md)。
- Chromium 原生對話框與回呼已驗證。原生裝置、其他瀏覽器及無障礙測試仍待實測。見 [待實測清單](./PENDING_TESTS.md)。

#### 元件 Code Review 決策

- P1-01 已完成。Input 的 `value` 和 `onChangeText` 為必填，由父層管理。見 [Input 規格](./INPUT_SPEC.md)。
- P1-02 已完成。NavigationBar 根據 callback 與 Disabled 狀態決定圖示的互動與無障礙語意。見 [NavigationBar 規格](./NAVIGATION_BAR_SPEC.md)。
- P2-01 已完成。App 固定使用 Light Mode，色彩集中在 `LightColors`，移除不再使用的主題切換邏輯。見 [App 架構](./APP_ARCHITECTURE.md#主題)。
- P2-02 已完成。Input 與 NavigationBar 的可操作圖示由父層提供無障礙名稱。
- P2-03 評估後保留 React Native `Modal`。現階段暫緩採用 Expo Router `formSheet` 或 Expo UI `BottomSheet`。見 [Bottom Sheet 規則](./APP_ARCHITECTURE.md#bottom-sheet-規則)。

正式頁面開發時，NavigationBar 接入 `ScrollView` 後檢查不必要的重新渲染（P2-04）。Bottom Sheet 接入正式表單後，確認鍵盤不遮住內容或關閉按鈕。驗證項目見 [待實測清單](./PENDING_TESTS.md)。

基礎元件全部完成後，安排一項 **Design Tokens Refactoring** 工作，合併 P3-01 與 P3-02：

- 統整 Component Size Tokens，將尺寸與間距分開管理。
- 統整 Disabled Color Tokens，確認命名與共用關係。
- List Divider 採既有不透明 #3C3C43。原始 Figma 顏色相同，透明度為 36%，厚度參考 1px。後續與全站 Divider 一併評估。
- List 次要文字沿用 Typography.caption 的 13／18、400。原始 Figma 參考 15／20、400，後續評估是否有共用的次要文字規格。

若日後統一 Icon 名稱型別，將 ListItem 與 Button、Input、NavigationBar 一起檢查。

### 原 Phase 5／6｜資料模型、Mock Data 與操作流程

原規劃的 TypeScript 資料型別、Mock Data、資料存取服務、頁面讀寫操作與假登入流程，納入 Phase 3 的 Page Integration 循環，依當前頁面或流程逐步完成。既有資料存取規範持續適用。Phase 7 至 Phase 11 保留原編號與安排。

### Phase 7｜部署 Web 測試版

- 將 Web 版本部署至雲端。
- 提供測試網址。
- 邀請多人試用。
- 收集操作問題與使用者回饋。

### Phase 8｜試用與調整

- 根據測試結果調整 UI。
- 修正操作流程。
- 調整資料欄位與功能。
- 確認產品需求。

### Phase 9｜建立 Supabase 後端

試用確認後才開始：

- 建立 Supabase Project。
- 建立 PostgreSQL 資料表。
- 設計資料表關聯。
- 設定 Row Level Security（RLS）。
- 設定 Storage（有需要時）。

### Phase 10｜串接正式資料

- 將 Mock Data 替換為 Supabase 資料。
- 實作正式資料查詢與寫入。
- 依 [Auth 規格](./AUTH_SPEC.md) 串接 Supabase Auth、正式登入方式與 Session 管理，完成合併的登入／註冊及登出流程。
- 依 [P29](./AUTH_SPEC.md#p29session-儲存恢復) 驗證 F03-A 永久等待的操作恢復，以及 F03-B 清理失敗後 Startup 對失效 Session 的拒絕。兩項均為正式上架必要條件。
- 確認使用者資料隔離及權限。

### Phase 11｜實機測試

- Android 實機測試。
- iOS 實機測試。
- 確認不同裝置的畫面與操作。
- 修正問題並準備正式發布。
- 正式營運前須停用 Mock Auth，並完成 [Auth Production Release Checklist](./AUTH_SPEC.md#production-release-checklist) 的所有 Release Blocker。

## 4. 資料存取程式碼規範

前期使用 Mock Data，但必須預留未來資料庫串接位置。

當頁面需要共用資料存取邏輯或資料庫串接時，使用既有的 Services 組織方式。Page 不直接呼叫資料庫。

範例：

```tsx
// TODO: 未來改為呼叫 Supabase，取得配方資料
const recipes = await recipeService.getRecipes();

// TODO: 接收資料庫回傳的配方資料
setRecipes(recipes);
```

新增、修改、刪除資料時，也必須標示未來需要呼叫資料庫的位置。

建議資料夾：

```text
src/
├── app/                  # Pages / Screens
├── components/           # UI Components
├── services/             # 資料存取服務
├── mocks/                # 假資料
├── types/                # TypeScript 資料型別
├── constants/            # Design Tokens
└── hooks/                # Custom Hooks
```

## 5. Codex 執行規則

1. 開始開發前，先閱讀本文件及專案其他相關規範。
2. 嚴格遵循開發階段與順序。
3. 不要自行提前建立 Supabase 或實作正式 Auth。
4. 未經確認，不要擅自新增大型套件或改變既定技術架構。
5. 每次修改應以當前階段的工作為範圍。
6. 修改既有檔案時，保留與當前任務無關的原有內容。
7. 若開發需求與本文件的規劃有衝突，先提出說明，不要自行改變開發方向。

### 固定開發流程

1. 閱讀 [AGENTS.md](../AGENTS.md)。
2. 閱讀本開發計畫。
3. 閱讀 [ERROR_LOG.md](./ERROR_LOG.md)，將相關 Prevention 納入本次計畫。
4. 執行 Native Capability Assessment。
5. 確認開發規格。
6. 執行開發。
7. 執行 Regression Test，將未完成的測試與驗收記入 [PENDING_TESTS.md](./PENDING_TESTS.md)。
8. 檢查 ERROR_LOG.md，依新問題或新發現新增或更新紀錄。
9. 進行 Code Review。
10. 依當次任務指示執行 Commit & Push。

---

文件版本：1.0
