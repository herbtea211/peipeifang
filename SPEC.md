# 配配方（Peipeifang）— 現行規格（SPEC）

- **分支**：`phase-4/page-integration`（第一輪 R01～R08 條件式結案基準 `d4dd1da`／最新基準 `f33bddb`）
- **技術棧**：React Native 0.88.1、Expo SDK 58、Expo Router、TypeScript、Light Mode Only；Recipe／Mock Auth 各以 AsyncStorage 獨立保存。
- **詳細技術規格**：見 `docs/APP_ARCHITECTURE.md`、`docs/RECIPE_SPEC.md`、`docs/AUTH_SPEC.md`、`docs/DATA_REQUIREMENTS.md`。
- **歷史歸檔**：第一輪紀錄已移至 `docs/archive/`（`HANDOVER.md`、`DEV_PLAN.md`、`PENDING_TESTS.md`、`ERROR_LOG.md`、`RECIPE_R01_REVIEW.md`）。

## 現行架構摘要
- **Auth 啟動與路由**：`src/app/_layout.tsx` + `src/hooks/use-auth.tsx` + `src/services/mock-auth.ts`
- **Recipe 流程**：`src/app/(tabs)/recipes/`（`index.tsx`、`add.tsx`、`[id]/index.tsx`、`[id]/edit.tsx`）+ `src/components/recipe-form.tsx`
- **資料與保護**：`src/services/mock-recipes.ts`、`src/services/recipe-deletion-result.ts`、`src/hooks/use-read-round.ts`、`src/hooks/use-recipe-page-read.ts`、`src/hooks/recipe-tab-guard.ts`、`src/utils/api-wait.ts`（支援自訂 deadline，預設 5 秒）

## 第二輪有效驗收考卷（AC-*）
- **AC-1（Android／iOS 原生實機啟動與雙返回）**：App 啟動離開啟動畫面進入 Login；Android 登入頁／Recipe Index 雙按返回行為正確（對應最新提交 `f33bddb`）。
- **AC-2（原生核心互動與 Safe Area）**：Login → Verification → 配方 → 採購 Sheet、返回手勢、系統鍵盤與 Safe Area 皆不遮擋 Bottom Tab／關閉鈕。
- **AC-3（UI-06／Android Verify OTP）**：輸入 12 只顯示 6 格數字、無原生小字重疊，且原生數字鍵盤與 AutoFill 正常。
- **AC-4（原生通知／Alert／讀屏）**：P25／P25-A／P25-G／P30 之原生 Alert、頁內確認互斥、Android Snackbar FIFO／Undo／重試、VoiceOver／TalkBack 皆通過。
- **AC-5（已確認差異與 Deferred 追蹤）**：
  - `P1-05`：Web Back → Edit／採購 → Detail → Forward 未儲存限制（PO 已接受延後）。
  - `P1-06`：`once` Focus wrapper 與 Detail → Edit 額外讀取檢討。
  - `P29`（Release Blocker）：正式 Supabase Auth 須解決 F03-A（Session 寫入永久等待）與 F03-B（補償清理失敗後 Startup 讀回失效 Session）。

## 邊界與禁區
- **嚴禁合併或 push 到 `master`／`main`**，所有作業僅限目前測試分支 `phase-4/page-integration`。
- **不改動**非任務範圍的 Auth、採購測試頁或共用元件；僅驗證受影響回歸。
- **未獲定案前**不得變更已核准的產品決策（P08～P28、P30）或移除既有 Accepted Risk 標註。
