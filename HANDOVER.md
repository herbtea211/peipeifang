# 配配方 Agent 團隊交接

## 2026-12-12｜Recipe Page Integration 交接

Repo 為 `herbtea211/peipeifang`，分支 `phase-4/page-integration`。已核對的功能基準為 [7c47dd6](https://github.com/herbtea211/peipeifang/commit/7c47dd6cbfeaaaef6d6aa7510aff416e2e1e15dc)，最終交接 SHA 由 PM 的結案報告記錄。

- R01～R06 與 R07-1／R07-2 為既有驗收基準。R07-3 已接入 Detail 離開前保存、P27 份量證據與目的頁就緒交接。R07-4 已接入 FIFO、Session／Sheet 保護、背景恢復及 P28-A。R08 已有核心 Chromium 回歸；Android／iOS 原生實機維持 **Not Verified**。詳見 [開發計畫](docs/DEV_PLAN.md) 與 [待測清單](docs/PENDING_TESTS.md)。
- 接手時以實際交接 SHA 為準，核對工作樹與遠端。先讀 [AGENTS](AGENTS.md)、[架構](docs/APP_ARCHITECTURE.md)、[資料契約](docs/DATA_REQUIREMENTS.md)、[配方規格](docs/RECIPE_SPEC.md) 與 [Auth 規格](docs/AUTH_SPEC.md)。此階段只涵蓋 Recipe Page Integration，Auth、採購測試頁與共用元件僅驗證受影響的回歸。
- P20 的 Web Forward 限制由 PO 接受並延至 P1-05。once Focus 保留 Accepted Risk，延至 P1-06。Mock 的終局證據限制與正式清理屬後續產品或 Supabase 工作。P29 F03-A／B 為正式上架 Release Blocker，保留 P1-02 及正式 Auth 階段的驗收。noStart 和正式採購功能延後。
- 原生匯出與 Chromium 的注入通知不構成原生畫面、手勢或讀屏驗收。產品顧問已完成審查，Product Owner 於 2026-12-12 核准 R01～R08 Recipe Page Integration 為 **Conditional Closure（條件式結案）**。結案驗收基準為 [d4dd1dae3bc16d1306e966849101109494ea0ad0](https://github.com/herbtea211/peipeifang/commit/d4dd1dae3bc16d1306e966849101109494ea0ad0)。Detail → Edit 額外讀取已確認為規格與實作差異，納入 P1-06 檢討，本階段未修改程式碼。既有 Accepted Risk、Deferred Verification、Not Verified 與 Release Blocker 均保留。見 [正式結案報告](https://chatgpt.com/space/page_91484c0ae4fc81918e2b71c000461d18)。適用範圍見 [核准的結案執行指令](https://chatgpt.com/space/page_c2f9169d1050819180c6af1ffec83b3e)。

## 2026-12-05｜R07-2 歷史交接

日期：2026/12/05
開始動作時間：08:15（台灣時間）

## 1. 專案概況

配配方（Peipeifang）是給餐廳廚師在工作現場查詢、整理與換算配方的手機工具。使用 React Native 0.88.1、Expo SDK 58、Expo Router、TypeScript 及 Light Mode Only。iOS、Android 是目標平台，Web 用於開發與測試。當前在 Recipe Page Integration，React Native 介面與操作先行，Recipe 與 Mock Auth 以各自的 AsyncStorage 資料保存；Supabase 與正式 Auth 延後導入。沿用 Native First、最小實作、既有元件重用和資料操作一致性原則。參見 [專案總說明](docs/PROJECT_GUIDE.md)、[開發守則](AGENTS.md) 與 [套件清單](package.json)。

## 2. Repository 與版本基準

- Repository：`herbtea211/peipeifang`，分支：`phase-4/page-integration`。
- R07-2 程式碼基準：`f2fbb1369231b6e9e1e1e7a56789a0d854e617b3`。建立交接文件前，本機與 GitHub 遠端 SHA 相符，工作樹與暫存區均乾淨。
- R07-2 提交：`feat: reconcile timed-out writes and session startup`，24 檔、+1262／−262，已推送。[GitHub 基準版本](https://github.com/herbtea211/peipeifang/commit/f2fbb1369231b6e9e1e1e7a56789a0d854e617b3)
- 前一階段提交依序為 R01 `7cf55fd`、R02 `1130226`、R03 `8883d50`、R04 `5a31033`、R05 `5e2ca6c`、R06 `baede8a`、R07-1 `1d61ce4`。實際交接版本為後續經 Product Owner 核准提交 `HANDOVER.md` 的 Commit。最終交接 SHA 由 Product Owner 提供。

## 3. 開發進度

| 階段 | 狀態與範圍 |
| --- | --- |
| R01～R03 | Completed。規格、平台盤點、清單與空狀態、新增配方及材料 Sheet。 |
| R04～R06 | Completed。詳情與即時換算、編輯與另存、刪除／復原與平台通知。 |
| R07-1 | Completed。讀取就緒、Skeleton、重試與 P23 清單競態防護。 |
| R07-2 | Completed，Step 1～8 Review Passed。逾時、結果證據、配方寫入、Mock Auth、結果確認入口及整合回歸。 |
| R07-3／R07-4／R08 | Not Started。依序為離開前儲存與導覽交接、操作佇列與跨頁鎖、整合及真機回歸。 |

以 [DEV_PLAN](docs/DEV_PLAN.md) 為進度主表。R01 的設計及平台盤點見 [R01 Review](docs/RECIPE_R01_REVIEW.md)。

## 4. 架構與關鍵檔案

- Auth 啟動與路由：[根 Layout](src/app/_layout.tsx) 的 Auth Gate 使用 [Auth Hook](src/hooks/use-auth.tsx)；[Login](src/app/(auth)/login.tsx) 與 [Verification](src/app/(auth)/verification.tsx) 透過 [Auth Attempt](src/hooks/use-auth-attempt.tsx) 管理確認、鎖及失效回呼。[Mock Auth](src/services/mock-auth.ts) 持有 OTP、Session 版本化保存與 Attempt ID。
- Recipe 流程：[Index](src/app/(tabs)/recipes/index.tsx) 管理清單、刪除／復原與確認後重讀。[Add](src/app/(tabs)/recipes/add.tsx)、[Edit](src/app/(tabs)/recipes/[id]/edit.tsx) 共用 [Recipe Form](src/components/recipe-form.tsx) 管理 Draft、原寫入及目的頁交接。[Detail](src/app/(tabs)/recipes/[id]/index.tsx) 負責換算與目前的失焦寫入。
- 資料層：[Mock Recipes](src/services/mock-recipes.ts) 管理使用者隔離、序列寫入、收據、Revision 與快照；[Deletion Result](src/services/recipe-deletion-result.ts) 負責刪除／復原證據比對。[Recipe Types](src/types/recipe.ts) 與 [Auth Types](src/types/auth.ts) 定義對應資料。
- 共用控制：[Read Round](src/hooks/use-read-round.ts) 供 Auth Startup 及 [Recipe Page Read](src/hooks/use-recipe-page-read.ts) 共用。[Tabs Layout](src/app/(tabs)/_layout.tsx) 與 [Tab Guard](src/hooks/recipe-tab-guard.ts) 管理頁面攔截。[API Wait](src/utils/api-wait.ts) 使用 [API 常數](src/constants/api.ts) 的 5 秒門檻。[Alert](src/utils/alert.ts) 供 Native／Web 提示使用，各流程保有自己的操作所有權。詳見 [架構](docs/APP_ARCHITECTURE.md) 與 [資料需求](docs/DATA_REQUIREMENTS.md)。

## 5. 已核准產品決策

| 決策 | 基準狀態 |
| --- | --- |
| P12／P16～P19 | 已實作適用範圍。每次等待獨立 5 秒；Unknown 保留原鍵與鎖，只確認原結果。讀取依規格重試。P18 重啟走正常載入，未決操作無跨重啟追蹤。 |
| P23／P24 | 已實作。歷史成功證據與目前資料分開確認；Startup 只有確認有效 Session 才進入受保護頁面，讀取連續失敗維持 Gate 並允許重試。 |
| P25／P30 | 已實作，Native 真機 Not Verified。Native 每輪一次 Alert，Unknown 同時開放頁內確認；兩入口互斥。Web 沿用 Confirm 及各原頁備援。 |
| P26 | 已實作保持 Unknown 與原鎖。矛盾時缺少權威裁決，屬 Accepted Risk。 |
| P27 | 已核准，Deferred 至 R07-3。 |
| P28 | 已實作。過期刪除週期重讀並安靜更新，只有仍有效的週期可有 Undo。跨頁通知留 R07-4。 |
| P29 | 已核准延後。Mock Auth 的 F03-A／F03-B 留正式 Supabase Auth，兩項仍為正式上架驗收條件。 |

決策原文見 [Recipe 規格](docs/RECIPE_SPEC.md) 與 [Auth 規格](docs/AUTH_SPEC.md)。

## 6. Accepted Risks

- `once` Focus：完成一次讀取後失焦再返回，讀取 wrapper 的 `canInteract` 可能維持 false。現行有效配方表單走自己的控制，原生路由仍待驗證。
- 歷史成功收據依賴配方仍存在。永久清除配方後，收據可能無法作為成功證據；缺失維持 Unknown。
- P18 強制關閉後，使用者可能不知道原操作結果，重做時可能重複新增。
- P26 真正的終態證據衝突維持 Unknown 與原操作鎖。P18 僅定義 App 重啟後的正常載入行為。重啟不代表原操作結果已確認，也不是已核准的衝突復原方案。正式後端再評估權威證據及可靠復原機制。

## 7. Deferred 與 Not Verified

- **R07-3 Deferred**：P27 Quantity Evidence、離開前儲存、導覽續行與來源／目的頁交接。
- **R07-4 Deferred**：操作佇列、跨頁鎖及通知意圖，包含 Sheet、Session 隔離與 Snackbar。
- **P29 Deferred**：F03-A 已送出的保存永久等待可能阻塞登出、清理及後續操作；F03-B 清理失敗後 Startup 可能讀回失效 Session。正式 Auth 必須驗證恢復、撤銷及一致性。
- **R08 Not Verified**：Android／iOS Alert、返回手勢、背景恢復、讀屏、Session 與 OTP 真機行為；跨 JS runtime 一致性另依 P29 驗證。完整待辦見 [PENDING_TESTS](docs/PENDING_TESTS.md)。

## 8. 測試基準

- **Verified**：Step 8 使用 Node 故障注入與 Chromium，跨流程矩陣共記錄 15 組情境，Chromium 有 35 個案例通過，包含 280px 與 R07-1 回歸。兩筆初跑的舊腳本或參數問題已重跑通過。未獨立量測的計數依原報告標示。
- **Verified**：Closure Review 對照 Step 8 受審版本並重跑 TypeScript、ESLint、Expo Web Build、Android Metro Export；Git Diff 與反向套用檢查通過。Android Export 屬打包驗證，真機另依 R08 驗收。
- 來源：[Step 8 完整報告與測試紀錄](https://chatgpt.com/space/page_d36b2b61c4f081918ad936bf404b1519)、[待測清單](docs/PENDING_TESTS.md)、[已知缺陷與預防](docs/ERROR_LOG.md)。Step 8 原始報告與紀錄未收入 Git，私人審查頁存取取決於帳號權限。若新團隊無權讀取，請由 Product Owner 轉交已匯出的 Markdown。

## 9. 下一個任務 R07-3

待指示開始。先讀 [DEV_PLAN](docs/DEV_PLAN.md) 的 R07 順序、[Recipe 規格](docs/RECIPE_SPEC.md) 的 P10／P11／P15／P20／P27、[資料需求](docs/DATA_REQUIREMENTS.md) 的 Detail／Edit 寫入順序，以及 [ERR-014／ERR-015](docs/ERROR_LOG.md)。程式從 [Detail](src/app/(tabs)/recipes/[id]/index.tsx)、[Mock Recipes](src/services/mock-recipes.ts)、[換算工具](src/utils/recipe-conversion.ts)、[Recipe Types](src/types/recipe.ts) 與 [Tab Guard](src/hooks/recipe-tab-guard.ts) 開始。

R07-3 依賴 R07-1 讀取就緒及 R07-2 結果分類與鎖。驗收每次換算操作的唯一識別、成功／失敗證據、寫入與收據的同次快照、相同值契約，以及 Quantity Revision 與 Operation Key 的責任分工。離開前確認儲存，驗證失敗選擇、無效輸入、單次導覽、URL 一致性、舊結果排除及目的頁就緒後交接。基準仍以 Detail 失焦寫入；具體實作待任務指示。

## 10. 新 Agent 接手流程

1. 依 Product Owner 提供的最終交接 SHA 核對 Repository、分支、HEAD、遠端及工作樹。比較該 SHA 與 R07-2 程式碼基準，確認唯一差異為新增已核准的 `HANDOVER.md`。遇到版本差異，保留既有變更並回報。
2. 依序讀 [AGENTS](AGENTS.md)、[PROJECT_GUIDE](docs/PROJECT_GUIDE.md)、[DEV_SETUP](docs/DEV_SETUP.md)、[DEV_PLAN](docs/DEV_PLAN.md)、[APP_ARCHITECTURE](docs/APP_ARCHITECTURE.md)、[RECIPE_SPEC](docs/RECIPE_SPEC.md)、[AUTH_SPEC](docs/AUTH_SPEC.md)、[DATA_REQUIREMENTS](docs/DATA_REQUIREMENTS.md)、[PENDING_TESTS](docs/PENDING_TESTS.md)、[ERROR_LOG](docs/ERROR_LOG.md)。
3. 以 GitHub 基準程式碼判定現行行為，對照正式規格與備註。PROJECT_GUIDE 的「測試資料不需永久保存」是通則，Recipe／Auth 模組規格已有本機持久化要求；架構與資料需求中的「待實作」表含歷史稽核與目標。DEV_SETUP 的機器路徑與驗證屬當時環境。這些是交接閱讀提示，其他規格衝突交由 Product Owner。
4. 由 Product Owner 決定產品行為。Agent 可處理已有可靠解法且符合規格的技術問題。遇到未核准產品決策、可能改變規格或架構、三次修正未成功、無可靠解法，或遇到額度、權限、費用限制，停止並回報。


### 接手確認報告

完成版本、文件及程式碼核對後，新 Agent 必須先提交接手確認報告，內容包含：

1. Repository、Branch、HEAD 與 Working Tree 狀態。
2. 必讀文件的閱讀結果。
3. 目前開發進度與架構理解。
4. 已核准產品決策及適用範圍。
5. Accepted Risks、Deferred 與 Not Verified 項目。
6. 測試證據的存取狀態。
7. R07-3 的任務範圍與依賴。
8. 發現的規格衝突、資訊缺口或接手阻斷問題。

若無法取得原始測試證據，須明確標示無法存取，不得宣稱已獨立驗證。接手確認報告須經 Product Owner 核准後，才能開始 R07-3。
