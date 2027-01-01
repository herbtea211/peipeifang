# Recipe Module Specification｜配方模組規格

- Version: 1.1 — R07 產品決策（待實作）
- Phase: Phase 4 — Page Integration
- Branch: `phase-4/page-integration`
- Status: Approved
- Specification: Q1–Q58、P01～P28
- Design Reference: `Recipe.zip`（原指令稱 `Recipe(1).zip`）及對話補充的材料拖曳示意圖

## 01｜Scope
本階段：Index、Add、Detail、Edit、材料 Sheet、材料 CRUD 與排序、即時比例換算、最新數量儲存、配方刪除與復原、Mock API、Loading／Empty／Error、Android／iOS／Web。

不包含正式 Supabase 串接、組織權限、材料主檔、採購盤點整合、版本及換算歷史、永久刪除。

遵循 AGENTS.md、DEV_PLAN.md、ERROR_LOG.md；先做 Native Capability Assessment；重用既有元件、Design Tokens 與原生能力；不逐一將 Figma Frame 轉為 View，不提前建立不必要的 Hook、Context、Service、Repository，不任意新增套件。開發與真機測試並行。

配方相關的 P08～P28 與 P30 已定案，實作與驗收進度見 [DEV_PLAN](./DEV_PLAN.md)；本文件描述產品目標。

## 02｜Navigation
- 在現有 Recipes Tab 下建立 Recipes Stack，保留 `/recipes`、Auth Guard 與既有 Tabs。第二個 Tab 維持「採購」。
- Index → Add → 儲存成功返回 Index。
- Index → Detail → Edit → 儲存成功或取消返回 Detail。
- 另存新配方成功進入新 Detail，移除舊 Detail／Edit stack，返回時回 Index。
- Add／Edit 重用 Tabs 上層的 Ingredient Bottom Sheet Modal，展開覆蓋 Bottom Tab。
- 全頁錯誤不顯示 NavigationBar／Bottom Tab。
- Add／Edit 的 Dirty Guard 與 Sheet 關閉流程沿用既有規格；Detail 依 P10 攔截可控的離開意圖。Web Back／Forward 依 P20 處理。
- App 背景、系統終止、Web 重整與關頁無法保證攔截或完成非同步儲存（P10、P18）。

## 03｜Index
- NavigationBar 標題「配方」，右側新增入口。
- 第一次進入、完整重啟或切換帳號時讀取該使用者全部有效完整配方，排除 Soft Delete 並依 createdAt 降冪。有效共用資料包含空清單，正常導航返回及切換 Tab 沿用同一資料。編輯不改排序。
- 初始讀取每次 3 秒，失敗或逾時自動重試一次，失敗後在清單區顯示重試連結並保留 Navigation Bar 與 Bottom Tab。單純切換 Tab 不撤銷該輪讀取。寫入及其結果確認維持原流程。
- iOS／Android 在有效清單或空狀態可下拉更新，等待期間保留內容並停用新增及刪除。每次等待 3 秒，首次失敗自動重試一次，最終失敗靜默保留原資料。進入 Detail 會作廢在途更新，切 Tab 則延續同一輪。Web 沿用瀏覽器重新整理。
- 清單以 FlatList 虛擬化渲染，保留群組樣式與一次只顯示一列的左滑操作。只有清單內容高於可用視窗時才顯示不可點擊的結尾圖示。判斷高度不計入結尾本身。空清單沿用插圖並顯示不可點擊的「點擊右上角 + 新增配方」。
- 無資料顯示 Empty State 插圖與非互動說明「點擊右上角 + 新增配方」，保留 NavigationBar／Bottom Tab 及唯一新增入口。
- 有資料以 FlatList 重用 ListItem，顯示名稱、右側進入 Detail Icon，點擊進入 Detail。內容超出可用視窗時才顯示隨內容捲動的結尾標記。
- 左滑刪除重用既有元件；先確認 Alert，取消無變更，確認呼叫 API；不得宣稱無法復原。成功移除，最後一筆刪除後顯示 Empty State。
- 刪除成功：Android Snackbar（復原）；iOS／Web Alert（復原、確定）。Android Long Duration，遵循平台及無障礙設定，不自建計時器；依 P06 使用原生 Snackbar 佇列。
- 刪除失敗：原配方保留；第一次提供一次重試（Android Snackbar；iOS／Web Alert 取消、重試），第二次僅通知；重新發起刪除重設重試次數。
- 復原成功（P07）：Android／iOS／Web 直接更新 Index，配方依原排序顯示，無額外成功通知。
- 復原：保留 ID、createdAt、材料、排序、關聯，回原排序位置；名稱衝突自動加可用編號，不確認。失敗維持刪除狀態，第一次提供重試，第二次僅通知。
- iOS／Android 前景清單的復原若在原等待內取得完整成功回應，且清單與讀取代次仍有效，可直接更新共用清單。Web、晚到回應、歷史收據、背景或資料不完整時仍依 P23／P28 確認目前資料。

## 04｜Add
- 新增配方與原料表單的數量欄位限制為數字、單一小數點及最多一位小數。空值不提示且不可儲存；離開不完整數值或輸入超界時，以不推動表單的欄旁提示呈現。
- 新增配方與原料表單變更後離開時，使用 12/21 圖稿的捨棄提示。繼續編輯保留草稿；關閉原料只捨棄尚未確認的原料變更。
- Add 優先在已確認的共用清單檢查同名。使用者取消同名確認時不送寫入；資料端在同一寫入序列重新核對名稱，名稱有變更時提供最新建議並重新確認。
- Add 寫入期間顯示全畫面遮罩。原等待內明確成功時使用伺服層回傳的完整配方更新共用資料。晚到成功只確認原寫入，依 P23 讀取目前資料。顯示成功約 0.5 秒後回清單頂端，讓使用者看到新配方。取消新增時保留原清單位置。明確失敗時保留草稿並顯示「儲存失敗請重試」。結果仍不明時沿用原操作識別的確認流程；重整待 R05-06。

- 初始：名稱與製成數量空白、單位份、材料空、儲存 Disabled。製成數量必填。
- 重用 NavigationBar、Input、Menu、新增材料 Button、ListItem、儲存 Icon。
- 儲存條件：名稱非空白、數量與單位有效、至少一筆材料且全部有效、未儲存中。
- 點擊儲存 → Loading → 名稱重複檢查／必要確認 → 原子性儲存配方及材料 → Index 更新；不額外成功通知。
- 新增時 originalQuantity = 輸入值，latestQuantity = originalQuantity。
- Dirty 比較初始表單，涵蓋名稱、數量、單位、材料新增編輯刪除排序；恢復初始即 clean。有變更離開須確認，取消保留、確認捨棄。

## 05｜Detail
- NavigationBar 配方名稱、返回與編輯 Icon；製成數量 Input、單位文字、材料清單。
- 正常由 Index 進入或返回 Detail 時，依 ID 使用同一帳號已驗證的完整配方，直接以 latestQuantity 初始化 Input。沒有對應有效共用資料時沿用 P08／P09 的直達或缺漏例外讀取。
- 換算公式：原始材料數量 × 最新製成數量 ÷ 原始製成數量。有效輸入立即換算，不等待 API、不 debounce、不修改原始資料、不使用已四捨五入值再次計算。
- 顯示四捨五入至最多 3 位小數、去尾零；正數若捨入為零顯示 `<0.001`。例：1.23456→1.235；0.0008→0.001；0.0001→`<0.001`。換算結果不受 Input 最大值限制。
- 無效或空白 Input：所有材料數量顯示 `-`，不換算、不儲存，恢復有效即重新換算。
- 僅 App 內可控的離開意圖考慮寫入（P10、P15）。Input Blur、Re-render、原地開啟 Alert／Menu／Sheet 或維持同一 Detail 不觸發寫入。
- 有效變更須在離開前確認儲存結果；確認失敗依 P11，結果未知依 P12。
- 重新讀取發現配方被刪除：返回 Index、通知「此配方已被刪除」、Index 重讀、停止新的換算寫入。
- P04：首次進入不存在、已刪除或無權存取的 Recipe ID，自動返回 Index 並移除無效 Detail 路由。Index 取得 Navigation Focus 後重讀，統一通知「無法開啟此配方」。Android 用 Snackbar Long，iOS／Web 用既有單鍵 Alert。無重試或復原操作，不揭露其他使用者資料。服務仍區分 found、missing、forbidden 與 deleted。一般 I/O 失敗依 P09。

## 06｜Edit
- 使用 Detail 原始資料建立獨立 Draft，不額外讀取 API，不使用換算後材料或 latestQuantity 作為原始數量。
- P1-03 的正常入口從同一帳號的共用完整配方建立 Edit Draft。直達或缺少對應的完整資料時，才依 User ID、Recipe ID 讀取原始配方並等待目的頁就緒。R07-3 的正常入口額外讀取屬歷史基準。
- P05：尚未取得有效原始配方時，直接進入不存在、已刪除或無權存取的 Edit URL，移除無效 Edit 路由並返回 Index。Index 取得焦點後重讀，統一通知「無法開啟此配方」。Android 用既有 Snackbar Long，iOS／Web 用既有單鍵 Alert。無重試、復原或另存入口，不揭露配方存在狀態或其他使用者資料。一般 I/O 失敗依 P09。已取得有效 Draft 後仍依下列 Save As 規則。
- 儲存需 dirty 且全部有效；恢復原始即 Disabled。
- 一般編輯明確成功時保留配方 ID、建立時間及清單排序，以寫入回傳的完整資料更新共用來源，顯示確認後返回 Detail，無額外讀取。結果確認、冪等重播或目的資料缺漏時保留既有讀取防護。
- 明確失敗解除儲存鎖，原表單保留全部草稿，並顯示「儲存失敗請重試」。結果未確認時沿用既有操作識別與確認流程。
- 修改 originalQuantity 但單位不變：保留 latestQuantity（例如原始 4→5、最新 10 維持 10）。單位變更：latestQuantity 重設為編輯後 originalQuantity；舊換算請求不得覆蓋重設值。
- 取消：無變更直接返回，有變更確認；取消離開保留 Draft，確認離開捨棄。
- 儲存發現配方已被其他裝置刪除：停止更新、保留 Draft，Alert 建議文字「此配方已被刪除，是否另存為新配方？」取消停留 Edit、可再編輯／儲存、不修改 DB。確認沿用 Add 驗證與重名規則，新配方 ID、新材料 ID、新建立時間、latestQuantity = originalQuantity，舊配方維持 Soft Delete；成功進入新 Detail，移除舊 Detail／Edit stack。

## 07｜Ingredient Bottom Sheet
- 在新增或編輯配方中，每次開啟新增材料 Sheet 時，名稱與數量空白、單位 g、確認 Disabled。數量必填，欄位有效才啟用確認。確認建立獨立 ID、附加至清單底部、關閉 Sheet、更新 Draft，不單獨呼叫 API。
- 編輯重用 Sheet，帶入原資料，同驗證，確認保留 ID／排序位置。
- 允許同名材料，各自獨立 ID，不合併、不提示；採購彙整延後。
- 關閉 Sheet：無變更直接關閉，有變更確認，取消保留、確認捨棄，恢復初始即 clean。
- 左滑刪除直接移除 Draft，不確認、不通知、不復原、不呼叫 API；最後一筆移除停用儲存。
- Add／Edit 拖曳排序：一筆隱藏 Handle，多筆顯示左側 Handle。長按 300 ms 開始拖曳，原生裝置回饋一次震動，拖曳列浮起加陰影，其餘材料即時讓位，靠近可見邊界時外層表單自動捲動。拖曳期間暫停其他操作、材料編輯及左滑刪除，按鈕保留進入拖曳前的視覺狀態。放手只更新 Draft 並恢復操作，取消保持原順序。正式儲存才寫入，Detail 依儲存順序顯示。
- **Implementation Prerequisite：已取得補充示意圖。長按左側把手後整列浮起並垂直移動，灰色插入線提示放置位置。進入實作前先評估既有 Gesture Handler／Reanimated，驗證拖曳與左滑、捲動及跨平台操作的相容性。未確認的動畫與邊界行為維持 Pending。此驗證僅影響拖曳功能。**

## 08｜Validation
- 使用者輸入的配方名稱最多 30 字，材料名稱最多 20 字。達輸入上限禁止繼續輸入，不限制中英文、不顯示計數器、trim 前後空白、純空白無效，前後端驗證一致。系統編號不計入配方名稱上限，完整名稱可以超過 30 字。Edit 能載入並保留系統產生的超長名稱；未更動名稱時，不因修改其他欄位或材料而截短或拒絕儲存。手動輸入的括號編號仍計入使用者輸入字數。
- 所有配方數量 Input（Add／Edit／Sheet／Detail）：新輸入最多 1 位小數，最小可輸入值 0.1，原上限 999999.999（以 1 位小數可輸入至 999999.9）。空白、零、負數、非數字及超範圍不得儲存。優先原生 Decimal Keyboard，既有有效值讀取及未變更欄位儲存保留原精度。顯示四捨五入至最多 3 位小數並去尾零，計算及持久資料不套用顯示精度。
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
- Index、Detail／Edit 的一般路徑共用完整配方。直達或無有效共用資料時沿用各目的頁例外讀取和導覽交接。
- 頁面讀取使用 Skeleton + Pulse，隱藏舊內容，保留並鎖定導覽列（P08／P09／P14）。操作等待使用 Spinner。
- Add／Edit 儲存顯示 ActivityIndicator、保留表單並鎖定欄位、材料、重複儲存及離開。必要重名／另存確認與當前操作的結果確認仍可操作；目的頁就緒後才解除交接鎖。
- P17 預設每次 API 呼叫或重試 5 秒，不含等待使用者確認，Index 初始讀取及更新依 §03 適用 3 秒。讀取逾時依 P09；寫入逾時依 P12；查詢逾時維持 Unknown。
- 一次獨立寫入使用唯一操作鍵或可靠識別。逾時沿用原識別確認結果；Unknown 期間只確認結果，不重新執行寫入。已確認終止後，新內容使用新鍵（P12）。
- 防止舊請求／重試覆蓋新換算值、重新讀取造成畫面回退、舊換算覆蓋單位重設、離開後回應錯誤導向、重複點擊重複寫入。採最小必要實作，不提前建複雜同步框架。

## 11｜Error Handling
- noAdd：新增／編輯／另存確認失敗，原設計插圖文字及重試入口，無 NavigationBar／Bottom Tab，保留完整 Draft；點重試回原 Add／Edit 恢復欄位、材料及排序，不自動送 API，使用者再點儲存。
- noStart：APP 無法正常啟動或進入主要畫面，原設計插圖文字，無 NavigationBar／Bottom Tab／重試按鈕，提示完全關閉 APP 再開啟；正式觸發條件延後。
- Index、Detail、直達 Edit 讀取失敗按 P09／P16 進行；每輪自動重試一次，仍失敗進全頁 noAdd。
- noAdd 的手動重讀進入新的 Skeleton 輪次。無效 ID、無權限及已刪除依 P04／P05 等既有規格處理。

| Operation | Retry |
|---|---|
| 新增／編輯／另存 | 返回表單手動儲存 |
| Index／Detail／直達 Edit 讀取 | 每輪一次自動重試，兩次失敗後從 noAdd 手動啟動新輪 |
| 刪除／復原 | 手動一次 |
| Detail 換算寫入 | 確認失敗才適用 P11／P16；未知結果依 P12 手動確認 |
| noStart | 手動重啟 APP |

## 12｜Platform Behavior
| Operation | Android | iOS／Web |
|---|---|---|
| 刪除確認、重名、未儲存變更 | Alert | Alert |
| 刪除成功 | Snackbar 復原 | Alert 復原／確定 |
| 復原成功（P07） | 無 | 無 |
| 刪除／復原首次失敗 | Snackbar 重試 | Alert 取消／重試 |
| 刪除／復原第二次失敗、配方已被刪除、無法開啟此配方 | Snackbar 無額外操作 | Alert 僅必要關閉 |
| 新增／編輯／另存成功 | 無 | 無 |

Android 優先原生 Snackbar Long，遵循無障礙設定，不自行計時。P06 接受 Android 原生佇列，刪除、復原及其他適用通知共用顯示佇列，動作依 P13 處理。各通知可操作自己的刪除週期，沒有最新通知優先權。已使用的動作、過期週期或舊帳號的動作不得啟動新的有效寫入。實作前確認 Expo 版本及現有套件。iOS／Web 重用既有 Alert／showAlert，Web 原生按鈕由瀏覽器決定，透過訊息說明確認動作。名稱一般鍵盤、數量 Decimal Keyboard，確認鍵盤與表單／Sheet 操作，保留原生行為。

## 13｜Component Reuse
盤點 NavigationBar、Button、Input、Menu、ListItem、Bottom Sheet、Alert、Icon、原生 ActivityIndicator、Android Snackbar。沿用 Colors、Typography、Spacing、BorderRadius、Shadows，延續 Light Mode Only。共用元件不足先確認 Props 與能力、最小修改、Auth 影響及 Regression Test。不為單頁建立重複 Token。

## 14｜Acceptance Criteria
### Index
- [ ] Empty／List、建立時間降冪、編輯不改排序、Add／Detail 導覽。
- [ ] 左滑、刪除確認取消、Soft Delete、復原原位置、重名復原、失敗重試、最後一筆刪除後 Empty。
- [ ] Android／iOS／Web 復原成功直接更新 Index、回原排序位置，無額外成功通知。
- [ ] Android 多筆連續通知依原生機制排隊，動作對應原配方與週期。重複動作、過期週期及登出後的動作無法再次寫入。
- [ ] P23：讀取與寫入回應逆序時不套用舊清單；必要時鎖定並確認讀取。確認讀取失敗後只重讀。
### Add
- [ ] 初始值、名稱／數量／單位／材料驗證、材料操作、重名確認取消、成功返回 Index 無額外通知、Dirty guard。
### Detail
- [ ] 原始資料、latestQuantity 初始值、即時換算、無效顯示 `-`、小數與極小數、原始值不變。
- [ ] P08 Focus 骨架鎖定、P10 單次續行、P15 無效輸入捨棄，目的頁資料及畫面就緒才解鎖。
### Edit
- [ ] 原始 snapshot、非換算值、dirty 且 valid 才可儲存、還原 Disabled、成功返回 Detail。
- [ ] 原始數量改變保留 latestQuantity、單位改變重設、重名排除自身、被刪除可另存、取消保留 Draft、另存新 Detail 與正確 Stack。
### Ingredient
- [ ] 新增預設、編輯帶入、驗證、重名允許、附加底部、編輯保留順序、左滑刪除、最後一筆停用儲存、Sheet dirty guard、拖曳及排序持久化。
### API／Error
- [ ] Skeleton／Spinner 各自適用；P14 骨架保留並鎖定導覽列；P17 預設每次呼叫或重試 5 秒；Index 讀取例外見 §03。
- [ ] P09 每輪兩次讀取均失敗後進 noAdd，隱藏導覽列；手動重試重新進 Skeleton，確認資料後解鎖。
- [ ] 確認表單寫入失敗時 noAdd 恢復完整 Draft；P12 Unknown 鎖定並同鍵確認；P13／P22 動作依 FIFO 與 Sheet 關閉條件執行。
- [ ] App 重啟、Web 重新整理、登出再登入後保留資料，User ID 隔離。重名編號不截短，Edit 保留系統產生的超長名稱。
### Platform／Regression
- [ ] Android Back、iOS gesture、Web back、Snackbar、Alert、Decimal Keyboard、Sheet 鍵盤、Tab，及系統淺色／深色偏好下 App 皆維持 Light Mode。
- [ ] TypeScript、ESLint、Expo Web Build、Auth、Navigation、共用元件、ERROR_LOG 回歸。
- [ ] 未執行真機測試記錄 PENDING_TESTS，不標記通過。

## 15｜R07 已定案產品行為 P08～P28、P30

P19 的 Auth 執行責任及全專案 Loading 原則見 [APP_ARCHITECTURE](./APP_ARCHITECTURE.md)。以下行為待實作驗收。

### P08｜Detail Focus 資料讀取

Detail 取得 Navigation Focus 時，已有有效共用配方則直接顯示。直達或缺少有效共用配方時：

1. 立即進入 Skeleton Loading。
2. 隱藏舊資料。
3. 鎖定操作。
4. 讀取最新配方。
5. 確認回傳資料有效。
6. 完成畫面更新。
7. 解除鎖定。

保留既有請求代次、Session、單位及 quantityRevision 防護。

必須消除 ERR-014 的舊資料操作窗口，而非僅在寫入階段捨棄失效資料。

### P09｜頁面讀取失敗

適用於 Index、Detail、直接進入 Edit，以及未來具有相同資料讀取需求的頁面。

- 首次讀取失敗，自動重試一次。
- 重試期間維持 Skeleton 與操作鎖定。
- 再次失敗，進入既有 noAdd 全頁錯誤。
- noAdd 隱藏 NavigationBar 與 Bottom Tab。
- 手動重試重新進入 Skeleton Loading。
- 確認資料有效並完成畫面更新後才解鎖。

無效 ID、無權存取及已刪除配方，依既有 P04／P05 規格處理，不視為一般 I/O 失敗。

### P10｜Detail 離開前儲存

採用離開前自動儲存，不新增儲存按鈕。

- 攔截 App 內可控制的離開意圖。
- 未變更或等價數量直接導覽。
- 有有效變更時，顯示 Spinner 並鎖定操作。
- 保留原導覽意圖。
- 等待明確寫入結果。
- 成功後更新儲存基準。
- 原導覽動作只執行一次。
- 目的頁完成必要資料讀取及畫面更新後才解除鎖定。

移除原本 Navigation Blur 後執行的非阻塞換算寫入。

App 背景切換、系統終止、Web 重新整理及關閉分頁，不保證能攔截或完成非同步寫入。

### P11｜Detail 換算儲存失敗

僅適用於 Confirmed Failure。

- 首次失敗自動重試一次。
- 再次失敗，提供「重試」及「放棄儲存」。
- 保留換算輸入及原導覽意圖。
- 重試成功後執行原導覽。
- 放棄儲存則捨棄本次未儲存輸入，執行原導覽。
- 等待使用者決定期間，維持其他操作鎖定。

放棄儲存不得觸發後續 Blur 寫入。

Unknown 狀態不得使用放棄儲存流程。

### P12｜API Timeout 結果確認

區分：

- Confirmed Success
- Confirmed Failure
- Pending／Unknown
- Skipped／Invalidated

寫入結果未知時：

- 維持操作鎖定。
- 使用原操作鍵或可靠的原操作識別確認結果。
- 不得因 Timeout 建立新的操作鍵。
- 不得直接重新發起可能造成重複寫入的操作。
- 確認成功後執行原成功流程。
- 確認失敗後執行對應錯誤處理流程。
- 結果仍未知時，提供手動確認結果的入口。
- 不允許直接放棄並離開。

查無操作紀錄不等於寫入失敗。

原操作仍在執行或結果未知時不得重送。沿用原 Promise 與寫入佇列外的唯讀同鍵紀錄，保留原始參數。晚回應與查詢最多觸發一次有效續行。歷史成功仍須依 P23 確認目前資料有效性。

Unknown 期間禁止重新執行原始寫入，包括同鍵重送，只允許觀察原 Promise 或唯讀查詢原結果。查無紀錄仍維持 Unknown。可靠確認操作已終止後，依既定成功或失敗流程續行。符合產品規格的後續重試仍須保留適用的冪等、操作識別及 Fingerprint 規則；本決策不新增任何自動寫入重試。

歷史操作成功與該結果目前是否仍有效，須分開判定。

### P13｜Snackbar 通知動作佇列

資料操作進行期間，若使用者觸發 Snackbar 的資料操作動作：

- 接收操作意圖並加入等待佇列。
- 等待目前操作及必要後續處理完整結束。
- 依 FIFO 順序執行等待中的操作。
- 執行前重新確認 Session、資料狀態及操作版本。
- 已失效的操作略過。
- Session 切換後，舊 Session 等待意圖失效。
- 所有有效等待操作完成後才解除鎖定。

區分：

- Native Snackbar Queue：通知顯示順序。
- Data Operation Queue：完整使用者資料操作順序。
- Storage Write Queue：底層持久化寫入順序。

目前操作的重試、結果確認及放棄儲存等錯誤處理，不得排到自身操作後方，避免 Deadlock。

保留 P06 原生通知機制及 P07 復原成功不額外通知規格。

### P14｜Skeleton 導覽列

- NavigationBar、Bottom Tab 保留顯示。
- 禁止操作。
- 維持頁面 Layout，避免 Layout Shift。
- noAdd 全頁錯誤仍隱藏兩個導覽列。

### P15｜無效換算輸入

Detail 離開時，若換算輸入無效：

- 直接捨棄無效輸入。
- 不觸發 API 寫入。
- 保留資料庫原有有效數量。
- 不顯示額外確認提示。
- 執行原導覽動作。

### P16｜手動重試

適用於已定義自動重試的操作流程。

- 每輪最多執行兩次：首次操作及一次自動重試。
- 兩次均失敗後等待使用者手動重試。
- 每次手動重試開啟新一輪。
- 不進行無限自動重試。

寫入結果未知時，遵循 P12，只進行安全的原操作結果確認，不直接重新寫入。

不得將此規格擴張為所有業務錯誤均須自動重試。

### P17｜API Timeout 門檻

配方 API 採用 5 秒預設門檻；Index 初始讀取及下拉更新依 §03 採用 3 秒。

- 每次 API 呼叫或重試重新計算時間。
- 不包含等待使用者確認的時間。
- API 提前回傳時立即進行後續處理。
- 不刻意等待滿 5 秒。
- 讀取逾時進入讀取重試流程。
- 寫入逾時進入結果待確認流程。
- 結果查詢逾時維持 Unknown。

逾時門檻只決定何時停止等待。Loading 可提前結束，原 API 仍可能繼續執行。

未來串接正式 Supabase API 後，再依實際效能數據評估調整。

### P18｜跨重啟恢復

不恢復未決操作。

- 不額外建立未決操作的持久化紀錄。
- App 重新啟動後依正常啟動流程讀取最新資料。
- 不追蹤上一次未確認的操作結果。
- 保留既有服務層冪等紀錄。
- App 執行期間仍嚴格遵守 P12。

已接受風險：

App 強制關閉後，使用者可能不知道原操作是否成功，再次新增時可能產生重複資料。

不得為避免此風險而擅自新增跨重啟操作恢復架構。

### P19｜Auth Timeout

Auth 遵循 P12、P17、P18。

- API Timeout 統一為 5 秒。
- 寫入結果未知時維持操作鎖定。
- 確認原操作結果後才執行後續流程。
- 確認 Session 有效後才進入 Main Tabs。
- 結果未知時不得重新發起登入操作。

正式 Supabase Auth 的結果確認能力，留待正式後端串接階段驗證。

### P20｜Web Back／Forward

接受 Expo Router 原生路由限制。

- 優先確保資料一致性與正確導覽目的地。
- 不強求完整保留瀏覽器 Back／Forward 歷史紀錄。
- 不自行建立瀏覽器歷史管理機制。
- 取消離開時，畫面、輸入資料及 URL 必須保持一致。

保留已知平台限制及實際驗收項目。

### P21｜通知入列回饋

- 不額外顯示「等待處理中」通知。
- 接收操作意圖並加入等待佇列。
- 維持目前操作的 Loading 狀態。
- 依 FIFO 執行等待操作。
- 所有有效等待操作完成後才解除鎖定。

Android 原生 Snackbar 點擊回饋列入實機驗收。

### P22｜Bottom Sheet 與通知動作

若 Bottom Sheet 開啟期間，原生平台允許觸發 Snackbar 資料操作：

- 接收操作意圖並加入等待佇列。
- 不強制關閉 Bottom Sheet。
- 允許使用者完成目前的 Draft 編輯。
- Sheet 關閉後，自動執行等待中的資料操作。
- 資料操作期間維持操作鎖定。

若原生平台已阻止通知動作，不增加額外處理機制。

### P23｜防止舊快照覆蓋較新資料

較早產生的快照不得覆蓋較新且已確認有效的資料。當 API 回應順序與更新順序不一致時，先確認資料有效性，必要時重讀，完成 UI 更新後才解除相關操作鎖。適用全系統資料操作、Mock Service 與正式 Supabase API。R07-1 實作範圍限 Recipe Index 的刪除／復原回應。

### P24｜Startup Session Read

- App 啟動先確認儲存的 Session，每次讀取獨立計時 5 秒。第一次失敗或逾時自動重試一次，第二次失敗維持啟動阻擋並顯示錯誤與手動重試。手動重試開啟新一輪。
- 確認有效才進入 Main Tabs，確認沒有有效 Session 才進入 Login。讀取失敗不得視為未登入。確認前不得開始登入，逾時或已失效的回應不得更新 Session 或導航。

#### P24-A｜AuthStart 錯誤呈現
保留既有啟動插圖、版面、Design Tokens 及 Typography。連續兩次讀取失敗後停止 Spinner，顯示「無法讀取登入狀態」及既有 Button「重試」。點擊後恢復 Spinner 並開啟新一輪，Session 尚未確認前維持啟動阻擋。

### P25｜Unknown Result Confirmation UI

- API 逾時且結果未知時維持操作鎖，顯示 Native Alert「尚未確認操作結果」，按鈕「重新確認結果」。Android 採用 `cancelable: false`。
- 按下後關閉 Alert，顯示既有 Operation Loading Spinner，執行原操作的結果確認，每次確認獨立限時 5 秒。
- 確認成功或失敗各自續行原流程。仍未知時再次顯示 Alert，維持操作鎖；同時最多一個 Unknown Alert 與一次確認，失效 callback 不得確認、更新或導航。
- 採用平台原生提示與既有 Spinner。

#### P25-A｜Native Alert 與晚回應
提示顯示期間若取得可靠終局，暫存結果並維持提示及操作鎖。按下「重新確認結果」後優先使用已有結果，已有可靠證據時不再查詢。必要資料、畫面及導覽交接完成後才解鎖，成功或失敗續行最多一次。

#### P25-B｜Expo Web
Android／iOS 採用 Native Alert。Web 採用 `window.confirm()` 並接受瀏覽器按鈕文字。僅回傳 `true` 時執行結果確認或使用已確認結果，回傳 `false` 時保留鎖及原操作識別。不建立 Web 專用 Dialog。

#### P25-C｜Web 取消後的備援入口
優先將原操作按鈕改為「重新確認結果」，點擊後重新開啟 `window.confirm()`，不重新執行原寫入。鎖定其他操作，完成必要處理後恢復原狀。

##### P25-C-1｜Recipe Form 的 Expo Web 備援入口
Add、Edit 及 Save As 的 Confirm 回傳 false 時，NavigationBar 右側的儲存勾選暫時替換成既有文字 Button「重新確認結果」，沿用 Typography 與 Design Tokens。按下只重新開啟 Confirm，沿用原鍵、Fingerprint、參數及操作鎖。其他操作保持鎖定。完成結果確認、資料及導覽交接後恢復原狀；窄螢幕仍須完整顯示文字並可操作。Android／iOS 沿用 P25／P25-A。

#### P25-D｜刪除／復原的 Web 備援入口
Web 的 `window.confirm()` 回傳 `false` 後，Index 顯示既有 Button「重新確認結果」，沿用 Design Tokens。按下只重新開啟 Confirm，保留原 Operation Key、原參數與操作鎖，不重送 Delete／Restore。確認結果並更新資料及畫面後，移除按鈕並解除鎖定。此流程不建立 Web Snackbar，Android／iOS 原生提示及 R07-4 通知佇列維持原規格。

##### P25-D-1｜Web Index 固定備援區（Approved，方案 B）
Confirm 回傳 false 或被瀏覽器抑制後，NavigationBar 下方固定區域顯示既有文字 Button「重新確認結果」，沿用 Typography 與 Design Tokens。按鈕不隨清單捲動，空清單亦可用，不替換右側新增圖示。僅重新開啟 Confirm，其餘操作維持原鎖，終局及必要畫面更新完成後移除。原生維持 P25／P25-A。

#### P25-F｜Detail 離開前儲存的結果處理（Approved，方案 A）

- Android／iOS 進入 Unknown 時，每輪嘗試呈現一次原生 Alert，並在 NavigationBar 下方固定區域提供既有文字 Button「重新確認結果」。同輪由第一個有效入口開始確認，其餘回呼失效。
- Web 使用 P25-B 的 `window.confirm()`。回傳 false、被抑制或無法呈現時保留原操作鎖，並在相同固定區域提供「重新確認結果」。按鈕只重新開啟 Confirm；回傳 true 才確認結果。
- 原操作結果仍未知時沿用原鍵及原參數，只進行唯讀結果確認。確認期間顯示既有 Spinner。已取得可靠結果時優先使用，避免額外查詢。
- 確認失敗且本輪自動重試用完，固定區域顯示既有文字 Button「重試」及「放棄儲存」。重試開啟新一輪；只有明確點擊「放棄儲存」才捨棄換算輸入並續行原導覽。
- 固定區不隨內容捲動，以既有 Design Tokens 排版，保留 NavigationBar 的編輯圖示。來源鎖及導覽交接遵循 P10，失效焦點或 Session 的回呼不得續行。

#### P25-G｜背景通知操作恢復（Approved，方案 B）

- Android Snackbar 的復原／重試在非 Index 執行時，若結果未知或背景讀取失敗，使用全螢幕 Modal 覆蓋目前頁面，並保留原頁及草稿。
- 結果未知時以「重新確認結果」唯讀查核原操作。讀取失敗時以「重試」重新執行失敗的同階段讀取。終局後的讀取重試不得重送寫入。
- 處理等待顯示 Spinner，保留 Session、原操作、FIFO 與互動鎖，同輪只接受一次操作。成功完成必要確認後關閉 Modal，留在原頁及原草稿。同配方重試刪除的導覽例外依 P28-A。

#### P30｜Native Unknown 頁內確認入口

Android／iOS 的 Add、Edit、Save As、Delete、Restore 進入 Unknown 時，同時開放既有「重新確認結果」頁內入口及 P25／P25-A 原生 Alert。配方表單沿用 NavigationBar 右側位置；Index 沿用 NavigationBar 下方固定區域。Auth 入口另見 [Auth 規格](./AUTH_SPEC.md)。

每輪只嘗試呈現一次原生 Alert。即使呈現拋出例外或原生未顯示，頁內入口仍可使用。Alert 與頁內按鈕互斥，第一個有效回呼開始確認、恢復 Spinner 並使其餘回呼失效。結果仍未知才開啟新一輪。保留原操作鎖、識別及證據，沿用 P23／P25-A 的續行規則。Web 維持 P25-B～F。

### P26｜終局證據衝突
原 Promise 與同一操作的可靠終局證據若真正衝突，維持 Unknown 與原操作鎖，不採用任一結果、不重送寫入。Mock 階段不新增權威終局紀錄或衝突處理 UI。App 重啟依 P18；正式 Supabase 階段再評估權威紀錄與恢復機制。

### P27｜Quantity Evidence（Approved，方案 B）
換算結果證據移至 R07-3，與 Detail 離開前儲存與導覽交接一起實作。必要範圍包含每次寫入的唯一識別、可靠成功／失敗證據、原寫入與收據的持久化一致性、相同份量值的結果契約、Quantity Revision 與 Operation Key 的責任區分、Unknown 確認及操作鎖／交接，遵循 P12／P17／P23／P25／P26。R07-2 Step 5 的失焦寫入為歷史基準。現行 Detail 依 P10／P15 處理可控離開意圖。

### P28｜過期刪除週期安靜更新（Approved，方案 A）
歷史成功與目前資料有效性分開判定。原刪除週期已失效時，依 P23 重讀目前資料，不顯示過期成功通知或 Undo；畫面更新後才解鎖。目前仍在原週期，沿用既有通知及 Undo。R07-4 的通知佇列與跨頁操作遵循同一規則。

#### P28-A｜重試刪除目前開啟的配方（Approved）
- 先前通知的刪除重試依 FIFO 入列。既有讀寫、原料 Sheet 與導覽交接完成後，即使同一配方仍開在 Detail 或 Edit，也在同 Session 重驗刪除週期並執行。
- 確認刪除成功且目前仍在同一配方頁與原刪除週期時，以全螢幕提示提供單一「確認」動作。確認前保持原頁鎖定；確認後重驗週期，再離開原頁回配方清單。這次導覽不詢問是否捨棄原頁草稿，也不另送換算寫入。清單資料就緒後，以唯讀查核再次確認復原資格；週期已失效或無法確認時不顯示復原通知。
- 第二次刪除確認失敗，只通知一次「第二次刪除失敗」，無重試動作，保留原頁與草稿。Unknown 維持原操作識別，依 P25-G 唯讀確認。已過期的歷史成功不顯示刪除提示。

## 16｜Deferred Items / Pending Decisions
正式 API：Supabase Schema、PostgreSQL Transaction、RLS、正式 Idempotency、跨裝置並行重名及寫入順序、未知儲存結果確認、永久清理政策、Timeout 實測、啟動失敗觸發。

後續產品：組織權限、跨模組引用、材料主檔、採購彙整、盤點。

開發前待確認：
- 拖曳圖已取得。手勢協調、鍵盤／輔助操作及未指定的拖曳細節仍待驗證或確認。
- 現有 Alert、Snackbar、NavigationBar Loading 能力。
- 原始設計與最新定案不同時，產品行為以最新定案為準，視覺仍核對設計。

原圖負責版面、構圖與素材參考，功能行為依最新已定案的本規格。已核對工作分支及設計圖，產品待決事項維持 Pending。逐圖對照、技術評估及後續任務見 [R01 Review Report](./RECIPE_R01_REVIEW.md)。
