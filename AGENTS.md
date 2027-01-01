# AGENTS.md

## Project Context

This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## 配配方專案規則

### 0. 團隊角色與協作

自 2026-12-31 起，以 `GUIDE_2026-12-31-01_PRODUCT_DEVELOPMENT_COLLABORATION.md` 為現行協作指南。第 00～02 章持續適用，依任務查閱其餘章節。本節落實新版角色與交接規則，與歷史角色描述衝突時，以新版指南為準。

- PO：產品設計、產品決策、開發優先級、階段性實機測試及最終驗收。PO 保留 Merge、Release 及額外費用的核准權。
- GPT 產品顧問：產品分析、方案評估、必要開發指令及成果審查。
- PM：任務拆解、派工、進度管理、必要測試、Code Review、驗收及交付。依實際程式碼、Git Diff 及執行證據驗收，按風險執行功能、回歸、自動測試與資料完整性驗證，保留必要證據。
- 開發工程師：程式實作、技術研究、必要自測及問題修正。完成實作和自測後直接交付 PM。

取消獨立測試工程師，由 PM 承接測試和驗收。PM 發現問題時安排工程師修正，完成必要複驗後直接推進下一項已定案任務，無須等待 PO 逐項確認。避免重複測試、交接及文件維護，維持品質、安全及資料完整性要求。

純技術問題由開發團隊自行查證、修正及驗證。遇到下列任一情況，暫停受影響的任務並回報進度、問題及已嘗試的解法，其他具備條件的任務繼續：

1. 查證後仍無可靠解法。
2. 缺少必要的產品決策。
3. 可能改變既有產品規格或系統架構。
4. 三次自動修正仍未通過測試。
5. 額度耗盡、權限不足或可能產生額外費用。

驗收區分 **Passed**（證據符合條件）、**Failed**（證據確認不符）與 **Not Verified**（證據不足）。保留歷史驗收及未驗證事項，依證據更新狀態。

### 1. 開始開發前必讀文件

開始任何開發工作前，先閱讀以下文件：

- `docs/PROJECT_GUIDE.md`：了解產品定位、功能與技術架構。
- `docs/DEV_SETUP.md`：了解開發環境與已完成的設定。
- `docs/DEV_PLAN.md`：了解開發階段與工作順序。
- `docs/ERROR_LOG.md`：核對過往錯誤，將相關 Prevention 納入本次實作及測試計畫。

如果文件尚未建立或內容不足，不要自行假設其中的規劃。

### 2. 開發順序

嚴格遵循 `docs/DEV_PLAN.md` 定義的開發順序。

目前開發方向：

- Phase 1、2 建立專案基礎架構與 Design Tokens。
- Phase 3 先建立頁面骨架，完成 Phase 4 共用組件後進入 Page Integration。
- 原 Phase 5／6 的資料模型、假資料、頁面操作與假登入，併入 Page Integration 循環。
- Phase 7 至 11 依既有計畫部署 Web 測試版、試用與調整、建立 Supabase 後端、串接 Auth 與正式資料庫、進行 iOS／Android 實機測試。

不要自行跳過階段或提前實作後續功能。

### 3. 前期資料處理原則

目前階段使用 Mock Data，不連接 Supabase。

- 使用 TypeScript 定義資料型別。
- 使用 Mock Data 模擬資料庫回傳結果。
- 新增、修改、刪除操作先在應用程式執行期間模擬。
- 一般 Mock 資料可只存在記憶體。配方快照、操作收據及 Mock Auth Session 依模組規格保存於本機 AsyncStorage，用於驗證重啟與操作一致性。
- 不需要實作真正的帳號驗證。
- 不要提前安裝或設定 Supabase。

#### UI First 與漸進式資料整合

- 開始每個頁面或流程時，確認當前的 Read、Write、Relation，再按需建立或擴充 TypeScript Types 和共用 Mock Data。
- 同一業務資料使用同一來源，跨頁面須同步反映變更。新需求影響既有資料時，在同一輪更新受影響的資料及頁面，複驗一致性。
- 每輪依開發計畫完成頁面與讀寫整合，更新 [資料需求文件](docs/DATA_REQUIREMENTS.md) 與開發進度後進行 Code Review。
- 按當前需求採用 Hook、Context、Service、Repository 或 API 層。正式 Database Schema 以已驗證的核心流程為依據，留到後端階段設計。

### 4. 預留未來資料庫串接位置

需要共用資料存取邏輯或串接資料庫時沿用 `services/`。Page 不直接依賴資料庫。

程式碼中必須使用清楚的註解，標示未來需要：

- 呼叫資料庫的位置。
- 傳送資料庫的參數。
- 接收資料庫回傳資料的位置。
- 處理資料庫錯誤的位置。

範例：

```tsx
// TODO: 未來改為呼叫 Supabase，取得配方資料
const recipes = await recipeService.getRecipes();

// TODO: 接收資料庫回傳的配方資料
setRecipes(recipes);
```

未來切換 Supabase 時，應優先修改 Services，不應大幅修改既有頁面。

### 5. 頁面與 UI Components 開發原則

- 依 Figma 設計與操作規格整合頁面，優先沿用現有共用組件及 Design Tokens。
- 實際出現重複需求時，再整理可共用的 UI 元素。
- 根據實際需求建立共用 Components。
- 不要為了抽象化而過早建立大量共用元件。
- 優先維持頁面結構清楚及跨平台相容性。

#### Minimal Implementation

- Native First：優先使用 React Native、Expo 與既有套件的能力。
- No Overengineering：依目前需求決定元件結構與介面。
- Single Responsibility：分清元件、父層及頁面各自的責任。
- Reuse First：優先複用既有元件、Design Tokens 與依賴。
- Necessary Only：只建立目前需要的 Props、State、Hook、Ref 與 View。Figma 的 Frame 層級供視覺參考，程式結構依版面與互動責任決定。

#### Native Capability Assessment

開發新元件前，核對專案安裝版本，盤點 React Native、Expo 與既有套件的元件及 API。確認 iOS、Android、Web 的支援差異與產品需求，列出可直接複用及需自行實作的部分，再決定元件架構。

優先讓產品規格適應原生能力，而非為非必要的互動差異增加技術複雜度。此原則適用於整個專案及所有開發階段。產品規格與原生能力有衝突時，先評估調整規格的可行性，經 Product Owner 確認後再執行。

#### Data Operation Consistency｜資料操作一致性

凡涉及資料庫及 Auth 的讀取、新增、修改、刪除、復原、Session 及其他資料操作，必須等待 API 回傳，確認操作結果，完成必要的資料、畫面及導覽處理後，才允許使用者進行其他操作。適用於所有 Module、Screen、Component 及開發階段，包括 Mock API 與未來正式 Supabase API。

1. 觸發資料操作。
2. 鎖定使用者操作。
3. 等待 API 回傳。
4. 確認回傳結果。
5. 執行必要的後續處理。
6. 確認畫面與資料狀態一致。
7. 解除操作鎖定。

- 資料尚未取得或尚未確認有效時，禁止操作舊資料。進入頁面或重新取得 Focus 如需讀取，等最新資料確認並更新畫面後才開放操作。
- 寫入期間禁止切換頁面、切換 Tab、返回及觸發其他操作。成功回傳後完成必要的畫面與導覽處理，再解除鎖定。
- Timeout 且寫入結果未知時維持操作鎖定，以原操作識別確認，依 P12 處理。P13／P22 允許接收通知意圖等待，P18 重啟後正常讀取最新資料；執行期間仍遵循資料操作一致性。
- 全域產品原則優先由可重用的程式邏輯落實。共用層負責跨功能一致的等待、重試及結果確認規則，各功能負責業務證據、操作鎖範圍及 UI／導覽續行。
- 既有規格有衝突時，列出衝突內容，交由 Product Owner 確認後才調整，不自行保留例外。

- 較早產生的快照不得覆蓋較新的有效資料（P23）。回應順序與更新順序不一致時，先確認快照有效性，必要時重讀；完成畫面更新才解除相關操作鎖。

#### Loading Pattern

- Page Data Loading 使用對應頁面配置的 Skeleton + Pulse，隱藏尚未確認的舊資料並鎖定頁面及導覽。優先重用 React Native View、Animated 與既有 Design Tokens。Reduced Motion 使用靜態 Skeleton，提供無障礙載入語意。
- Operation Loading 使用 Spinner，優先重用 ActivityIndicator，保留目前畫面並鎖定其他操作。API 回傳即進行後續處理。
- Loading 顯示與操作鎖定獨立。Skeleton 的導覽列保留顯示並停用（P14），noAdd 隱藏兩個導覽列。

#### Data Operation Consistency｜開發與 Code Review 必查

後續每個開發任務與 Code Review 均須核對下列項目。涉及資料操作時，應以實際操作或延遲／故障注入驗證，TypeScript、ESLint 與 Build 通過僅屬技術檢查。

- [ ] 觸發時鎖定操作，並等待 API 回傳。
- [ ] 確認回傳結果，涵蓋成功、失敗與逾時。
- [ ] 完成必要的資料、畫面及導覽處理。
- [ ] 核對畫面與已確認的資料狀態一致。
- [ ] 只在約定的流程完成點解除鎖定，檢查重入與重試。
- [ ] 驗證焦點重讀、返回、Tab、其他入口及通知動作，確認沒有提前導覽或操作舊資料的時間窗口。
- [ ] Native First 與平台限制經實際查核；列出衝突及未實測項目，提交 Product Owner 確認。
- [ ] Skeleton／Spinner 使用正確，包含 Reduced Motion、無障礙及獨立操作鎖。
- [ ] 核對資料有效性、來源鎖與目的頁資料／畫面就緒的交接。
- [ ] 注入讀取與寫入回應逆序，核對快照有效性、確認讀取、失敗重試及畫面解鎖。
- [ ] 驗證 Session 隔離、原操作鍵與冪等；舊帳號意圖、失效資料與晚回應不可交接至新帳號。
- [ ] 登入結果確認須核對原嘗試識別、Session 有效性及操作所有權，並分別驗證儲存層的寫入順序與 UI 層的回呼失效。
- [ ] 新的 API 等待優先沿用 `waitForApi`。分開判斷等待狀態與業務結果，保留原 Promise；使用者確認時間不列入 API 預算。
- [ ] 驗證每次 API 等待獨立計時、啟動 Session 讀取失敗仍阻擋登入，以及 Unknown 保持原鍵、僅唯讀確認、原回應與查詢最多續行一次。驗證提示與 Spinner 交接、失效 callback 及平台限制（P24／P25）。
- [ ] 驗證操作佇列 FIFO、執行前重驗與死鎖防護；當前操作的確認、重試與放棄可直接處理。

### 6. Supabase 與 Auth 延後實作

在產品完成前期試用與調整之前：

- 不建立 Supabase Project。
- 不建立正式資料表。
- 不實作正式 Auth。
- 不串接正式資料庫。

只有進入 `DEV_PLAN.md` 的後端開發階段，才開始處理這些工作。

### 7. 修改程式碼的原則

- 優先修改當前開發階段需要的檔案。
- 不要擅自修改與任務無關的程式碼。
- 不要擅自改變既定技術架構。
- 不要未經確認就新增大型套件或第三方依賴。
- 遇到規劃衝突時，先說明問題並等待確認。
- 完成任務後，說明修改的檔案及內容。

### 8. Error Log 與錯誤預防

- 開發前核對本次工作是否涉及過往錯誤，優先將相關預防措施納入實作與測試。
- 開發中遇到既有問題，先評估已驗證的修法是否適用。遇到新問題，記錄環境、現象與調查結果，優先定位根本原因，避免以無關重構掩蓋問題。
- 開發後、Code Review 前，檢查並視需要更新 [Error Log](docs/ERROR_LOG.md)，補充根本原因、修正方式及具體預防措施。區分已驗證、待驗證及尚未解決的問題。
- 同一問題更新原紀錄，保留已修正的歷史紀錄。沒有新問題或新發現時，維持既有紀錄。尚未完成的測試與驗收記在 [PENDING_TESTS.md](docs/PENDING_TESTS.md)，並以 Error ID 或文件連結交叉引用。

---

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch `https://docs.expo.dev/llms.txt` — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use Expo Router for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required.

Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.

Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies.
- Docs: https://docs.expo.dev/versions/latest/index.md