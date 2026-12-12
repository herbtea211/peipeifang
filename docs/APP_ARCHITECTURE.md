# 配配方 App 架構參考

本文件記錄目前的路由、Layout 職責與導覽規則。開發階段與進度由 [DEV_PLAN.md](./DEV_PLAN.md) 維護。

## 開發原則

優先讓產品規格適應原生能力，而非為非必要的互動差異增加技術複雜度。此原則適用於整個專案及所有開發階段。產品規格與原生能力有衝突時，先評估調整規格的可行性，經 Product Owner 確認後再執行。

### Data Operation Consistency｜資料操作一致性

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
- 失敗或逾時依已定案的錯誤流程處理，不能視為成功。以資料正確性為優先考量。
- 既有規格有衝突時，列出衝突內容，交由 Product Owner 確認後才調整，不自行保留例外。

#### Loading Pattern

- Page Data Loading 使用對應頁面配置的 Skeleton + Pulse，隱藏尚未確認的舊資料並鎖定頁面及導覽。優先重用 React Native View、Animated 與既有 Design Tokens。Reduced Motion 使用靜態 Skeleton，提供無障礙載入語意。
- Operation Loading 使用 Spinner，優先重用 ActivityIndicator，保留目前畫面並鎖定其他操作。API 回傳即進行後續處理。
- Loading 顯示與操作鎖定獨立。Skeleton 的導覽列保留顯示並停用（P14），noAdd 隱藏兩個導覽列。

開發及 Code Review 驗收沿用 [AGENTS.md](../AGENTS.md) 的必查清單。

## 已實作的頁面架構

```text
Root Layout
│
├── Auth Layout
│   ├── Login Screen
│   └── Verification Screen
│
└── Main Tabs Layout
    ├── Recipes Stack
    │   ├── Recipe Index
    │   ├── Add（新增配方與材料 Draft）
    │   ├── Detail（即時份量換算）
    │   └── Edit（編輯與另存）
    ├── Purchase Screen
    ├── Bottom Tab
    └── Bottom Sheet
        ├── Recipe Ingredient Sheet
        └── Purchase Sheet Content
```

Root 也保留原有 Expo 範例的獨立路由 `/starter` 與 `/explore`。這兩頁由 Starter Layout 管理。

## Layout 職責

| Layout | 檔案 | 職責 |
| --- | --- | --- |
| Root | `src/app/_layout.tsx` | 管理頂層 Stack，保留全域 Theme Provider 與啟動畫面。 |
| Auth | `src/app/(auth)/_layout.tsx` | 管理 Login 與 Verification 的測試導覽。此 Stack 不顯示 Bottom Tab。 |
| Main Tabs | `src/app/(tabs)/_layout.tsx` | 顯示配方與採購的 Bottom Tab，管理共用 Bottom Sheet。配方 Index／Detail 首次讀取失敗或 Add／Edit 儲存失敗時暫時隱藏 Tab。Tab Layout 也承載 Detail 背景工作的通知。 |
| Recipes | `src/app/(tabs)/recipes/_layout.tsx` | 配方 Tab 的 Stack，Index 為初始頁，停用原生 header。 |
| Starter | `src/app/(starter)/_layout.tsx` | 保留 Expo 範例原有的 Web 與原生分頁介面。 |

## 主題

App 固定使用 Light Mode。`app.json` 為 `userInterfaceStyle: "light"`，Root Layout 使用 React Navigation 的 `DefaultTheme`，Web 使用 `color-scheme: light`。產品色彩統一從 `src/constants/theme.ts` 的 `LightColors` 取用。

## 實際畫面與路由

Expo Router 的括號群組不會出現在網址中。

| 路由或元件 | 實際檔案 |
| --- | --- |
| `/` 啟動入口 | `src/app/index.tsx`，依 Mock Session 轉往 `/recipes` 或 `/login` |
| `/login` | `src/app/(auth)/login.tsx` |
| `/verification` | `src/app/(auth)/verification.tsx` |
| `/recipes` | `src/app/(tabs)/recipes/index.tsx` |
| `/recipes/add` | `src/app/(tabs)/recipes/add.tsx`，新增配方 |
| `/recipes/:id` | `src/app/(tabs)/recipes/[id]/index.tsx`，完整讀取與即時換算 |
| `/recipes/:id/edit` | `src/app/(tabs)/recipes/[id]/edit.tsx`，編輯與另存 |
| `/purchase` | `src/app/(tabs)/purchase.tsx` |
| `/starter` | `src/app/(starter)/starter.tsx` |
| `/explore` | `src/app/(starter)/explore.tsx` |
| Bottom Tab | `src/app/(tabs)/_layout.tsx` |
| 共用 Bottom Sheet | `src/components/ui/bottom-sheet.tsx` |
| 開啟 Sheet 的 Context 與 hook | `src/hooks/use-bottom-sheet.ts` |
| 臨時測試畫面框架 | `src/components/preview-screen.tsx` |

執行 `npm run web`，開啟 Expo 顯示的網址即可依序操作 Login → Verification → 配方。Verification 也可返回 Login。進入配方後可用 Bottom Tab 切換採購，採購頁仍有「開啟 Sheet」測試按鈕。配方 Index 切至前景時重讀目前使用者的清單。

## Bottom Sheet 規則

- Main Tabs Layout 保存目前的 Sheet 內容。預設關閉，關閉時清空內容。
- 採購與新增配方各自傳入 Sheet 內容。新增配方以自訂 header 和關閉攔截處理材料 Draft，採購沿用原 footer 關閉按鈕。共用容器處理顯示、遮罩和關閉，頁面專屬內容留在對應的 Screen。
- 容器使用 React Native 的透明 Modal 與底部 Safe Area。展開時全頁遮罩覆蓋 Bottom Tab 並攔截操作。按「關閉 Sheet」後可繼續使用分頁。
- 採購保有測試按鈕。新增配方的材料新增與編輯共用 Sheet。關閉先檢查 Sheet Draft，確認後才更新配方 Draft。
- P2-03 評估後保留 React Native `Modal`。現階段維持既有的跨平台遮罩、關閉策略和尺寸控制，暫緩採用 Expo Router `formSheet` 或 Expo UI `BottomSheet`。

## Recipe 導覽與儲存

- Add 使用 Stack 移除防護與 Tabs 的 tabPress 攔截。有未儲存變更時詢問，儲存中鎖定離開。材料 Modal 優先處理本身關閉。
- Index、Detail、Add、Edit 共用 RecipeErrorScreen。讀取錯誤的按鈕直接重讀，儲存錯誤的按鈕恢復原 Draft，由使用者手動重新儲存。
- Add 儲存成功返回 Index，清單在取得焦點後重讀。
- Detail 依登入 User ID 與路由 Recipe ID 讀取，不依賴 Index 傳入資料。Navigation Focus 讀取時鎖定操作並以請求代次保護畫面。可控的離開意圖遇到有效且有變更的數量，先確認 `latestQuantity` 寫入及結果，才依 P10／P15 續行。單純失焦不寫入。
- Detail 重新讀取確認配方已刪除時返回 Index 並通知。首次進入不存在、已刪除或無權存取的 ID，返回並重讀 Index，移除無效路由，透過 Tabs 統一通知「無法開啟此配方」。資料讀取失敗仍走既有錯誤流程。
- 現行 Edit 入口以 User ID 與 URL 的 Recipe ID 透過一次性頁面讀取取得完整原始配方，再建立獨立 Draft。由 Detail 進入時，導覽交接等待 Edit 就緒。未取得有效配方時依 P05 移除無效路由、返回並重讀 Index，再顯示中性通知。讀取失敗仍用 noAdd 重讀。與配方規格 §06 的 Detail 快照策略差異留 P1-06 核對。
- Add 與 Edit 共用 RecipeForm、材料 Sheet、Dirty Guard、儲存鎖定及 5 秒 API 預算。Edit 成功回原 Detail，另存成功移除舊 Detail 與 Edit。原生重設 Recipes Stack 為 Index 與新 Detail；Web 先返回 Index 註冊歷史，再推入新 Detail。
- Index 沿用 ListItem 左滑與刪除確認，持久化成功才更新清單和 Empty State。成功寫入使舊清單讀取失效，Index 取得焦點時仍重讀。P07 復原成功後，各平台直接更新 Index，配方依原排序顯示，無額外成功通知。
- P06：依 Session User ID 掛載一個 Android Expo UI SnackbarHost。R02／R04 背景訊息與 R06 復原／重試一起進入原生佇列，採 Long 及原生動作，無優先權。已安裝的 Expo UI 58.0.28 沒有公開的 dismiss、replace 或清空佇列 API，Host 卸載會取消原生 coroutine。
- iOS 沿用原生 Alert，Web 沿用瀏覽器 dialog，由訊息說明確認所對應的操作。動作只消耗一次，綁定 Session 和刪除週期。切換帳號時舊通知回呼失效，已送出的寫入仍只作用於原帳號。

## R07-1 已實作的頁面讀取

- Index、Detail 在 Focus、直達 Edit 在首次掛載時使用共用讀取流程。Detail → Edit 核對 Session 與配方 ID 的有效 snapshot 仍可直接進入表單。
- 同步讀取鎖阻擋操作與 Tab；Stack 移除防護限於目前焦點頁。Skeleton 以原生 Animated opacity 呈現，Reduced Motion 使用靜態骨架。讀取中保留停用的導覽列，noAdd 隱藏兩列。
- 每輪最多兩次、每次 5 秒。晚回應及失去焦點或卸載的請求不能套用。有效資料渲染提交後才解鎖，P04／P05 狀態循原路由回 Index。
- 本階段保留既有 Detail 離開後寫入。完整離開前儲存、寫入結果確認及跨頁通知動作等待分別留給 R07-3、R07-2、R07-4。

- P23：Index 在寫入前記錄讀取代次、可操作狀態與已收到的寫入回應數。若其間有較新讀取、寫入回應或資料尚未就緒，捨棄整批回傳快照。前景以既有 Skeleton／讀取鎖開確認讀取，取代在途舊讀取；失焦時由下一次 Focus 確認。noAdd 重試僅重讀。

## R07 錯誤處理矩陣

以下為 R07 稽核時的實作基準，保留作為回歸對照。配方產品目標以 P08～P28、P30 為準，Auth 的 P29 見 [Auth 規格](./AUTH_SPEC.md#p29session-儲存恢復)，實作進度見 DEV_PLAN。通知沿用平台原生 UI。Android 的配方通知共用 P06 原生 Snackbar 佇列，iOS／Web 沿用 Alert。

| 頁面與條件 | 提示與導覽列 | 畫面／Draft | 重試與位置 | 寫入行為 |
| --- | --- | --- | --- | --- |
| Index／Detail 首次讀取或直接進入 Edit 後讀取失敗 | 全頁 noAdd；隱藏 NavigationBar／Bottom Tab | 無已載入資料，未建立 Draft | 手動重讀；成功回原頁，再次失敗留在錯誤畫面 | 唯讀 |
| Index／Detail 背景讀取失敗 | 連續兩次失敗後通知「資料更新失敗」；既有導覽列仍在 | 保留清單／詳情及目前畫面 | 自動一次；結果失效即略過，不再重試 | 唯讀 |
| Detail／Edit 收到無效 ID；Detail 已載入後讀到已刪除 | P04／P05 通知；返回 Index 並重讀，顯示 Index 導覽列 | 移除無效路由；直接進入 Edit 時尚無 Draft | 無重試入口 | 唯讀 |
| Add／Edit／Save As 儲存失敗或逾時 | 全頁 noAdd；隱藏兩個導覽列，攔截離開 | 保留名稱、製成數量、材料與排序 | 手動重試先回原表單；使用者再按儲存 | 同內容沿用操作鍵；已完成操作回放；逾時後原寫入可能完成 |
| Edit 儲存時原配方已刪除 | 表單上顯示另存確認 | 取消保留 Draft，保留在 Edit | 取消後再儲存會重新檢查原狀態 | 取消不寫入；另存確認後才建立新配方 |
| Material Sheet 無效輸入／有變更關閉 | 無效時停用確認；有變更關閉時確認捨棄。Modal 遮住底部 Tab | 取消關閉保留 Sheet Draft；確認有效後才更新父表單 | 留在 Sheet 修正或回原表單 | 只更新記憶體 Draft |
| Detail 換算數量寫入失敗 | 第二次失敗且操作仍有效時通知「單位換算未儲存」 | 不攔截離開；下次 Focus 讀取持久化值 | 背景自動一次 | 寫入前核對帳號、單位、版本；輸入綁定已知缺陷見 ERR-014 |
| Delete／Restore 寫入失敗 | 首次失敗提示重試，第二次只通知；保留現有導覽列 | 保留最後一次成功寫入的清單 | 手動一次，留在 Index | 同鍵重試並檢查刪除週期 |
| Restore 成功 | P07 無額外通知；Index 顯示原排序 | 復原最後一筆時離開 Empty State | 直接更新 Index | 單次快照寫入 |
| App 啟動失敗 | noStart 正式觸發條件延後 | 尚無此流程 | 待正式觸發條件定案 | 不適用 |

## R07 資料操作一致性重新稽核

以下保留 R07 原始程式碼稽核。表內的「待定案」描述稽核當時的狀態，最新結論見下方的目標架構與 [配方產品規格 P08～P28、P30](./RECIPE_SPEC.md)。

| 流程 | 觸發、等待與鎖定 | 結果、畫面與導覽 | 稽核 |
| --- | --- | --- | --- |
| Start | AuthProvider 啟動後等待 AsyncStorage；初始化期間只顯示 AuthStart | 讀取並檢查 Session 後才顯示受保護的導航；讀取或解析失敗以未登入處理。正式 noStart 觸發條件仍延後 | 符合目前初始化流程 |
| Login | OTP 建立為同步 Mock；有結果才前往驗證。社群登入等 Session 寫入，提交入口防重入，Email 輸入與清除仍可操作 | Session 寫入成功才交給路由保護切換；失敗提示及解除鎖定 | 社群待補完整輸入與導覽鎖，確認路由交接完成點 |
| Verification | 重發為同步 Mock；六位數驗證等待 Session 寫入。鎖輸入、重發與畫面返回箭頭 | 持久化成功才進入受保護區域；錯碼留頁，寫入失敗提示並清除輸入 | Auth Stack 沒有與驗證鎖連動的系統返回、手勢或 Web Back 防護 |
| Recipe Index | 初次與每次 Focus 讀取；初次可用新增／Tab，背景重讀期間舊列、左滑與新增仍可用 | 利用請求代次隔離舊回應。首次失敗走 noAdd；背景自動重試一次，再失敗保留清單並通知 | 存在可操作舊資料的窗口，讀取鎖及失敗後的畫面待定案 |
| Recipe Add | 表單與材料操作先改記憶體。儲存鎖防重入，攔截返回與跨 Tab，等待建立結果 | 確認儲存才回 Index；失敗／逾時進 noAdd 並保留 Draft，手動返回表單。來源表單解鎖沒有等待 Index 重讀完成 | 單頁寫入防護符合；與 Index 的交接待補，逾時未知結果待確認 |
| Recipe Detail | Focus 重讀時保留上次內容，仍可換算、編輯或離開；Navigation Blur 啟動非阻塞換算寫入 | 首次失敗可重試；背景讀取／寫入各自重試一次後通知。背景回應可能重配舊輸入與新版本 | 違反讀取鎖與寫入順序；ERR-014 由 P08 先關閉讀取窗口 |
| Recipe Edit | 從 Detail 接收已載入快照；直接進入時讀取，載入期間返回／切 Tab 尚可用。儲存沿用表單鎖 | 等待更新結果才返回 Detail；失敗保留 Draft，逾時進 noAdd。返回後 Detail 獨立重讀 | 表單寫入防護符合；直達讀取、快照交接及目的頁解鎖待補 |
| Save As | 原配方被刪除時先確認，取消不寫入；確認後在既有表單鎖內建立 | 成功進新 Detail；Web 先回 Index 再推入新路由，現有交接未等 Index 或目的 Detail 結果。失敗沿用 noAdd 及同鍵重試 | 寫入先於跳轉；跨路由交接與逾時未知結果待處理 |
| Delete | Index 確認後同一配方防重複，其他配方、Tab、導航仍可操作 | 持久化成功才更新清單並通知；失敗原清單保留，一次手動重試 | 只鎖同列；整段操作鎖及通知動作待補 |
| Restore | 原生通知動作發起；帳號、週期及重複動作有防護，其他入口仍可用 | 持久化後更新清單，P07 無額外成功通知；失敗一次手動重試 | 同列防重入符合；跨頁觸發及整段鎖待補 |
| Tab Navigation | 切換 Tab 本身不寫入。現有 Guard 主要處理配方表單 | Index／Detail Focus 會讀取。Detail 切走才啟動換算寫入；Delete／Restore 等待時也可切走 | 缺少與資料流程共用的導覽限制 |
| Bottom Sheet | 材料 Sheet 只操作記憶體 Draft；採購 Sheet 為展示。表單儲存期間禁止開啟材料 Sheet | 驗證材料後才回填父 Draft；取消依既有捨棄確認 | 現有 Sheet 本身無 API；其他資料操作鎖期間不得透過跨 Tab 或通知繞過 |

### ERR-014 修正計畫（P08）

- 每次 Detail 取得 Focus 即進入 Loading，隱藏舊內容，封鎖換算、編輯、返回、手勢、Tab 等入口。以最新請求代次判定回應，資料驗證及畫面更新完成後才解鎖。
- 保留 `quantityRevision`、服務層單位／版本檢查、請求代次、帳號隔離及既有冪等防護。測試延遲讀取中無法輸入或離開，涵蓋單位改變、A → B → A、單位相同但版本改變、刪除復原和換帳號。
- P04 無效／已刪除配方保留既有導覽與提示。一般 I/O 失敗依 P09 進入 noAdd；故障注入需確認舊內容不再開放操作。

### 決策前的規格衝突與稽核紀錄

本表保留原審查問題。已確認的目標行為見下一節。

| 議題 | 現行規格及衝突 | 待確認／必要修正 |
| --- | --- | --- |
| Index／Detail 首次及背景讀取 | RECIPE_SPEC §10 允許首次 Loading 導覽並在背景保留畫面；§11 背景失敗通知後保留原畫面。Detail 可操作舊資料與 P08 衝突。 | 確認 Index Loading 是否隱藏或唯讀展示舊清單；確認 Index／Detail 最終讀取失敗使用現有 noAdd 重讀，或留在鎖定畫面提供明確重試。 |
| Detail 換算寫入 | RECIPE_SPEC §05 明定失去 Focus 觸發且不阻擋離開。 | 確認儲存觸發點改為可攔截的離開意圖，或明確儲存；確認兩次寫入失敗後留頁、重試或允許明示放棄。保留錯誤通知與版本保護，重新驗證所有返回入口。 |
| 表單跨頁交接與逾時 | RECIPE_SPEC §10 的 5 秒逾時解除限制並進 noAdd；原請求可能仍在寫入。Web 另存藉由中間 Index Focus 安排歷史。 | 確認未知結果時可用的重試及離開操作。復用現有同鍵回放，目的頁從適當的 Loading 開始，避免 Web 中間畫面提前可操作。 |
| Delete／Restore 與 P06 | P06 接受排隊及多筆有效通知。現行按配方鎖允許另一配方或通知在寫入中啟動操作。 | 保留原生佇列。確認忙碌時按通知動作的處理方式，以及通知觸發操作時所在頁面的鎖定範圍。各動作在寫入前仍核對帳號、週期及冪等鍵。P07 維持無成功通知。 |
| Auth 與共用導覽 | Login／Verification 部分控制項鎖定；原生／Web 返回及跨頁交接未一同等待。 | 用既有導航攔截與各頁狀態補足。延遲 Session 寫入，驗證輸入、清除、重送、系統返回、手勢、Web Back 及登入狀態交接。確認失敗或取消後可重試。 |

### R07 架構準則

- Auth Stack／Provider 負責 Session 與 P19。各頁負責資料與 UI 狀態；既有按 Session 掛載的 UserTabs 優先負責跨頁操作鎖與通知意圖。Session 切換使舊等待意圖、晚回應及導覽續行失效；已送出的寫入仍綁定原帳號。
- 來源頁同步防重入，沿用 RecipeTabGuardContext、usePreventRemove 與原導覽動作的單次續行。目的頁確認資料及畫面就緒後才解除交接鎖。轉場動畫僅表示視覺轉場。Web 採 P20，取消離開須維持 URL、畫面與輸入一致。
- 每次呼叫或重試有 5 秒門檻（P17）。服務結果分為 Confirmed Success、Confirmed Failure、Pending／Unknown、Skipped／Invalidated。Unknown 時保持鎖定，以原識別查詢；歷史成功與現在的有效性分別判定。P18 重啟後走正常讀取，無未決操作恢復。
- Native Snackbar Queue 管通知顯示；Data Operation Queue 等待當前操作及其 UI／導航處理後依 FIFO 執行；Storage Write Queue 沿用每使用者的持久化序列。三層各自負責不同完成點。當前操作的錯誤確認、重試與放棄直接處理。
- P13／P21 接收通知意圖，執行前重驗 Session、資料與版本，不新增排隊提示。P22 僅在平台允許按下 Snackbar 時接收，Sheet 繼續編輯 Draft，關閉後再執行；全部有效等待操作完成才解除資料鎖。
- Android／iOS 手勢及 Snackbar 仍待實機。App 背景、系統終止及 Web 跨文件離開無法保證等待非同步工作。沿用原生與既有機制，避免新增全域操作管理器、導航攔截器、自訂 Snackbar、瀏覽器歷史管理及跨重啟未決恢復。

### R07-2 共用責任與實作進度

- Product Principle：P12、P16～P19、P23～P25 定義等待、證據、操作鎖與提示。採用原 Promise 加寫入佇列外的唯讀同鍵紀錄，兩者競爭時僅允許一次有效續行。
- Shared Logic：優先共用單次限時等待、讀取輪次與代次失效、結果查詢防重入及單次續行。Auth Startup 與 Recipe 頁面讀取可共用底層，Recipe Hook 保留 Focus／Blur、Stack／Tab Guard、畫面提交後解鎖及 F04 確認讀取。
- Feature Logic：Auth、Recipe 保留操作識別、資料與版本驗證、Session 所有權、成功／失敗續行及各自的鎖。完整導覽交接及跨頁通知鎖分別留給 R07-3／R07-4。
- 已核准共用 `waitForApi`、`useReadRound` 及沿用各功能操作鎖。Auth 不依賴 Recipe Hook。結果觀察層依實際呼叫端需求決定是否抽離，提示函式依 P25 平台規格整合。
- Step 1 已通過 Review。Step 2 的 `useReadRound` 管理讀取輪次、每次 5 秒等待、一次自動重試、同步代次、失效及卸載防護；Recipe wrapper 持有 Focus／Blur、once、Stack／Tab Guard、noAdd 與畫面提交後解鎖，既有 Session 所有權及 P23 呼叫端維持原設計。Auth Startup 重用此讀取輪次；Auth Gate 與頁面 Guard 各自處理導覽。
- `useReadRound.status` 描述畫面狀態：`idle` 尚未開始，`loading` 等待本輪或下一次讀取，`ready` 已接收本輪資料，`failed` 本輪未完成。同步 `getGeneration()` 與畫面狀態的 `roundId` 不一致時，畫面只保留舊顯示狀態，不能視為現行結果或作為解除操作鎖的依據。
- `invalidate(false)`（預設）同步作廢舊輪次並保留顯示狀態，適用於卸載清理或失焦時需保留既有畫面的呼叫端。`invalidate(true)` 同時進入 loading，等待下一輪。未來 Auth Startup 若作廢輪次，必須繼續阻擋登入；只在當前代次的有效 Session 判定與畫面提交後開放導覽，不能僅依據保留的 ready。當同步 `onStart` 拋出例外，本輪進入 failed，不發出讀取；提交後可手動開啟新輪。
- Auth Startup 已接入 useReadRound，讀取結果確認後才掛載 Protected Routes。P24-A 使用原 AuthStart 插圖、Spinner 及既有錯誤／重試 UI。取得儲存值後能判定缺少有效 Session 才開放 Login；資料來源失敗仍維持 Gate。Login／Verification 在有效且同 Attempt ID 的 Session 證據確認後發布登入狀態。P25-E 的 Web 備援固定於 NavigationBar 下方，Native 使用原生 Alert。Web Delete／Restore 使用 P25-D-1 固定備援區。Step 7 依 P30 由共用函式每輪呈現一次原生結果提示，頁面同時開放既有備援入口。兩入口共用該輪確認；清理時使過期回呼失效。各流程仍擁有原操作、提示清理、證據查詢、操作鎖與終態交接；Web 備援入口維持 P25-C～E。

- Step 4 Recipe Form 的本地寫入流程保留原 Promise，使用原操作識別唯讀查詢。每次確認各等 5 秒。AsyncStorage 讀取不支援取消，逾時作廢該次等待，舊回應不能採用；下一次手動確認可對原識別重新發出唯讀查詢。同一時間只有一次有效確認，底層已逾時讀取可能仍在執行。已知拒絕先核對收據，Unknown 保持原 Draft 與操作鎖。原生使用單鍵 Alert，Web Confirm 取消依 P25-C-1 使用 NavigationBar 右側的既有 Button。各入口由當次流程持有，卸載後回呼失效。
- 寫入成功後先確認目的資料，再交給目的頁既有 Focus 讀取。來源頁保持鎖定至交接，讀取失敗使用 noAdd 只重讀。Web Save As 維持 Index 歷史交接，過渡期間由既有讀取守衛與 Index 的交接守衛封鎖操作。

- 若原 Promise 的可靠終局與同鍵收據矛盾，Mock 無獨立的提交證據可裁決。維持 Unknown 與既有鎖，不採用任一結果。P26 接受此恢復限制，重啟依 P18，待正式 Supabase 評估權威結果紀錄。
- Step 4 來源頁確認目的資料後，僅為既有 dispatch 解除 Stack 移除攔截；來源操作鎖留到卸載。目的頁 Focus 開始時同步取得讀取鎖，提交資料畫面後釋放。跨 route 的攔截註冊精準時序仍留待驗證。


- Step 5 Index 接入刪除／復原結果觀察及 P25 提示。成功先透過同一輪新快照讀取清單與 lifecycle，使用既有讀取代次作廢舊請求。確認讀取失敗只重讀，畫面提交後才解除操作鎖。依 P28，只有目前仍是原刪除週期時顯示成功通知及 Undo，週期已變更則安靜更新。確認失敗也先重讀並等待畫面提交，通知重試前再重驗原週期與操作鍵。R07-4 佇列及跨頁通知依同一原則。
### R07-3／R07-4 現行實作

- Detail 在 App 內可控的離開意圖上處理有效新份量，沿用 Stack／Tab 守衛。份量服務以原操作識別保存及確認證據；來源保留鎖，目的頁依 `RecipeDetailHandoffContext` 回報焦點、資料與畫面就緒。Step 5 的失焦寫入屬歷史基準。
- `UserTabs` 按 Session 建立 `RecipeOperationQueue`。讀取守衛、正在使用的原料 Sheet 及導覽交接會暫停 FIFO 續行；退出 Session 使舊意圖與回呼失效。原生 Android Snackbar 負責通知呈現與點擊，資料佇列負責執行順序。
- 背景操作以 `useBackgroundRecipeDeletion` 搭配全螢幕恢復畫面處理 Unknown 與讀取失敗。P28-A 的同配方刪除只在確認後放行目前頁面至 Index，待 Index 就緒並核對週期後決定復原通知。原生返回、手勢、Snackbar、焦點與讀屏仍待實機。

### 後續評估檔案

| 範圍 | 主要檔案 |
| --- | --- |
| Start、登入與驗證 | `src/app/_layout.tsx`、`src/app/(auth)/_layout.tsx`、`src/app/(auth)/login.tsx`、`src/app/(auth)/verification.tsx`、`src/hooks/use-auth.tsx` |
| Index、刪除、復原及通知 | `src/app/(tabs)/recipes/index.tsx`、`src/app/(tabs)/_layout.tsx`、`src/components/recipe-update-notice.android.tsx`、`src/components/recipe-update-notice.tsx` |
| Detail、Edit、Add、另存與共用導覽 | `src/app/(tabs)/recipes/[id]/index.tsx`、`src/app/(tabs)/recipes/[id]/edit.tsx`、`src/components/recipe-form.tsx`、`src/hooks/recipe-tab-guard.ts` |
| 持久化保護及 Sheet 回歸 | `src/services/mock-recipes.ts`、`src/services/mock-auth.ts`、`src/components/recipe-ingredient-sheet.tsx`、`src/components/ui/bottom-sheet.tsx` |

## 未來規劃

- 配方、採購的詳情等瀏覽頁面原則上保留 Bottom Tab。
- 驗證畫面目前以導覽測試為主。正式登入、驗證、配方 CRUD 和採購流程依開發計畫實作。
- 正式頁面完成時可移除臨時測試文字、按鈕及畫面框架。

## 維護方式

新增、移除或調整頁面、Layout 或導覽規則時，同步更新本文件的路由圖、職責與檔案對照。功能驗證後才從「未來規劃」移到已實作說明。
