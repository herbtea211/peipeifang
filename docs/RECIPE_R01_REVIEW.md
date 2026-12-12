# Recipe R01｜Development Preparation Review

本頁保留 R01 原始盤點及規劃。現行配方行為見 [配方規格](./RECIPE_SPEC.md)，已實作的讀寫、導航交接及背景操作見 [架構](./APP_ARCHITECTURE.md)。

- Repository：`herbtea211/peipeifang`
- Branch：`phase-4/page-integration`
- 基準：`f6b3e5b13df0d7bb8e41a14710938bacc2c9e4c7`。開工時工作區乾淨，與本機追蹤分支無 ahead／behind。
- 交付：[產品規格](./RECIPE_SPEC.md)、本報告與 [開發計畫](./DEV_PLAN.md)。Recipes Stack 架構方向已核准，後續個別新增檔案路徑為提案。
- 依據：AGENTS、DEV_PLAN、ERROR_LOG、AUTH_SPEC、PENDING_TESTS、APP_ARCHITECTURE、DATA_REQUIREMENTS、既有元件規格、設計 Tokens 與分支原始碼。實作與架構文件在 Auth 入口已有時間差，目前以程式碼為準。

## Final Review Approved

2026-11-30 核准產品規格、Recipes Stack 與依 User ID 使用 AsyncStorage 單一快照的 Mock API 持久化方案。R01 為 Completed，R02 為 Ready，等待下一階段開發指令。剩餘技術風險依各任務驗證。

> R06 後續決策 P06 已定案採用 Android 原生 Snackbar 佇列。下方 Host 取代、清空舊通知及最新通知限制為 R01 的歷史評估，現行規格與驗收條件見 [RECIPE_SPEC](./RECIPE_SPEC.md#12platform-behavior)。

## 1. 設計圖對照

路徑相對於 `Recipe.zip`。共 14 張 PNG，加上對話補圖。資產原檔保留到所屬任務選用。下表的元件欄為預計重用。

| 原始路徑 | 畫面與狀態 | 元件 | 差異或待核對 |
| --- | --- | --- | --- |
| `Recipe/index/default.png` | Index 空清單 | NavigationBar、Tabs、Image | 白底留白依原圖，維持插圖與新增圖示，無額外文字按鈕。 |
| `Recipe/index/haveProduct.png` | Index 有資料 | NavigationBar、ListGroup／ListItem、Icon、Tabs | 向右導覽已畫出，左滑刪除與通知依規格。第二個 Tab 圖上為「準備」，定案維持 App 的「採購」。 |
| `Recipe/add/default.png` | Add 空表單與鍵盤 | NavigationBar、Input、Button、Menu | 圖示數量空白，規格初始為 1 份。首個聚焦欄位及自動鍵盤待核對。 |
| `Recipe/add/keyin.png` | Add 已輸入名稱、數量，未加材料 | NavigationBar、Input、Button、Menu | 範例為 40 人份。單位以 23 種 Display Label 為準，未加材料不可儲存。 |
| `Recipe/detail/default.png` | Detail 配方與材料 | NavigationBar、Input、ListGroup／ListItem、Tabs | 畫面數值為範例，顯示值與格式依換算規格。 |
| `Recipe/detail/edit.png` | Edit 有原始配方與材料 | NavigationBar、Input、Button、Menu、ListItem | 版面沿用原圖，確認依 dirty／valid 控制，Form 與材料列的編輯、排序入口需可獨立操作。 |
| `Recipe/add/newContant/sheet.png` | 新增材料 Sheet，初始／鍵盤 | BottomSheet、NavigationBar、Input、Button、Menu | 圖上初始數量空白及「克」，規格採 1 g。關閉、確認與 Dirty guard 依規格。 |
| `Recipe/add/newContant/sheet/keyin.png` | 新增材料 Sheet 已輸入 | BottomSheet、NavigationBar、Input、Menu | 數量欄使用 Decimal Keyboard，原圖鍵盤為視覺參考。編輯帶入資料的獨立狀態未附圖。 |
| `Recipe/add/newContant/sheet/done.png` | 確認材料後回 Add | NavigationBar、Input、Button、ListItem | 一筆只顯示編輯入口，拖曳把手隱藏。圖上「克」依規格顯示 g。 |
| `Recipe/error/noAdd.png` | 儲存及首次讀取全頁錯誤 | Image、ThemedText、可操作文字 | 共用插圖、文案、重試按鈕，隱藏 NavigationBar／Bottom Tab。儲存錯誤重試返回完整 Draft，首次讀取錯誤重試直接呼叫讀取 API。 |
| `Recipe/error/noStart.png` | 啟動全頁錯誤 | Image、ThemedText | 文案提示關閉再開，沒有重試按鈕，正式觸發延後。 |
| `Recipe/img/index/ChatGPT Image 2026年5月29日 下午05_17_35 1.png` | 空清單獨立插圖 | Image | 核對顯示尺寸及裝飾性語意。 |
| `Recipe/img/error/未正常儲存 1.png` | noAdd 獨立插圖 | Image | 與原圖文字、重試操作搭配。 |
| `Recipe/img/error/app目前無法啟動 1.png` | noStart 獨立插圖 | Image | 與原圖文案搭配。 |
| 對話補圖（ZIP 外） | Add 多筆材料，長按拖曳前／進行中 | ListItem 視覺、Icon、Gesture Handler、Reanimated | 左側把手、浮起整列與灰色插入線已確認。動畫時長、超出列表與自動捲動細節未定。列右側是獨立編輯入口。 |

## 2. 現有架構

| 區域 | 分支實況 | 整合方向 |
| --- | --- | --- |
| Root／Auth | `src/app/_layout.tsx` 有 GestureHandlerRootView、AuthProvider、DefaultTheme、Protected Stack。初始化由 AuthStart 處理。`src/app/index.tsx` 按 Session 導向 Login 或 Recipes。Auth Stack 在 `src/app/(auth)/_layout.tsx`。 | 保留 guard、啟動流程與 starter／Explore。 |
| Tabs／Recipes | `src/app/(tabs)/_layout.tsx` 的 Expo Router Tabs 註冊 recipes／purchase，預設隱藏 header。現有 `recipes.tsx` 是單一測試頁，含登出與 Sheet 測試入口，沒有 Recipes Stack。 | 已同意建立 Recipes Stack，用 `(tabs)/recipes/_layout.tsx` 與 `index.tsx` 取代平面 route，維持 `/recipes` 與 recipes Tab，將 Add、Detail、Edit 限於 Recipes stack。配方 ID 走路由，Draft 留在記憶體。編輯沿用 Detail snapshot，重整、直達 Edit 或失去 snapshot 的可接受行為待核對。 |
| Sheet | Tabs Layout 保存 ReactNode，`src/hooks/use-bottom-sheet.ts` 只提供開啟入口，現有 onClose 直接清空。透明 Modal 在 Tabs 之上。 | 已同意重用 Tabs 上層的 Modal，材料內容及 Draft 由表單擁有。需讓關閉先詢問材料表單，並支援設計中的 header 關閉／確認及確認後關閉。共用介面若需調整，複驗採購 Sheet。 |
| 焦點／返回 | 既有 Recipes 沒有資料焦點讀取或 dirty guard。Expo Router 提供焦點 API 與 usePreventRemove，Tabs 另有 tabPress。 | 用焦點事件管理資料讀取並以真實失焦觸發 Detail 儲存。以移除 guard 涵蓋 Stack 返回，再檢查 Tab、系統手勢與瀏覽器歷史。Modal 開啟以 onRequestClose 優先。重整、關分頁及強制結束依規格可中斷。 |
| 全頁錯誤 | Tabs 內既無全頁錯誤路徑，也未針對子路由隱藏 Tab；Root 初始化為原生載入畫面。 | 在 Recipe 範圍比較依子路由隱藏 Tab 與 full-screen 呈現。先證明表單 instance 保留、Back 安全及 Auth guard 有效。noStart 正式觸發延後。 |
| Tokens | `src/constants/theme.ts` 的 LightColors、Typography、LayoutSpacing、BorderRadius、Shadows、MaxContentWidth 可重用。APP_ARCHITECTURE、`app.json`、Root DefaultTheme 與 `src/global.css` 一致固定淺色。 | 優先沿用 Tokens，原圖的單頁差異先核對。以系統兩種偏好驗證 App 仍維持淺色。 |
| Session／資料 | `src/hooks/use-auth.tsx` 用 AsyncStorage 2.2.0 保存 Mock Session，Recipe 可從 `useAuth().session?.user.id` 取隔離鍵。`src/services/mock-auth.ts` 以記憶體管理 OTP 並提供可注入失敗的模擬行為。Repo 尚無 Recipe API／Storage／fixtures。 | Recipe 共用服務及型別，依使用者 ID 分開持久化。沿用同一 AsyncStorage 套件，Session 與 Recipe 使用不同鍵，登出只清 Session。 |

## 3. 元件重用

下列路徑以 `src/` 為基準。

| 元件／路徑 | 現有 Props 及行為 | 使用情境、缺口與回歸 |
| --- | --- | --- |
| NavigationBar `components/ui/navigation-bar.tsx` | title／showTitle、左右 icon／可見／disabled／accessibilityLabel／onPress、scrollY。原生 Pressable 與動畫高度。 | Index／Detail 直接用。表單的儲存 Spinner 需要最小的右側替換能力，確保清除按鈕命中及 disabled／busy 語意。回歸 Login、Verify、Explore、標題置中與捲動。 |
| Button `components/ui/button.tsx` | level、label、左右 icon／show、disabled、loading、onPress、haptic、字體及圓角覆寫、accessibilityLabel。自帶 500ms 點擊節流及 alignSelf。 | 新增材料、單位觸發可用。單位置於頁面 Layout，Menu 的呈現及關閉由表單協調。儲存用導航列 Spinner。共用改動才需額外回歸 Auth／Explore。 |
| Input `components/ui/input.tsx` | 受控 value／onChangeText、placeholder、maxLength、keyboardType、secureTextEntry、returnKeyType、onSubmitEditing、onFocus／onBlur、autoFocus／autoCorrect／autoCapitalize、accessibilityLabel、右圖示及回呼／標籤、disabled、helperText、error。 | 名稱、數量直接用。數量草稿保留字串，確認鍵盤與貼上後的驗證；焦點樣式沿用。回歸 Login。 |
| Menu `components/ui/menu.tsx` | groups；每列 id、label、onPress、selected、disabled；群組與分隔線。 | 重用固定 23 單位。元件沒有浮層、觸發器、焦點還原；以 Recipe 表單的呈現方式接合，回歸 Explore、鍵盤、選擇後收合。 |
| ListItem／ListGroup `components/ui/list-item.tsx`、`list-group.tsx` | label、labelDetail、detail、leftIcon、rightIcon、onPress、onDelete；Group title／items（每列 id）。Swipeable、群組互斥與 Web 鍵盤刪除。圖示無獨立操作 Props。 | Index 直接用。材料列需要獨立編輯、拖曳把手和鍵盤／無障礙替代操作；先比較最小的列擴充與 Recipe 專用組合。回歸現有 swipe、關閉後卸載及 Explore。 |
| BottomSheet `components/ui/bottom-sheet.tsx` | visible、onClose、children。Modal、Safe Area、ScrollView、固定關閉按鈕。 | 外殼可用；確認 footer／header 的最小調整與 dirty close，驗證採購、Web 焦點與 Android Back。 |
| Alert `utils/alert.ts` | showAlert 沿用 RN 簽名。Web 單鍵 alert、雙鍵 confirm，後者恰好一個 cancel；不支援原生 Options／preferred／自訂瀏覽器按鈕文案。 | 一般兩選擇可比較直接重用，復原／確定與取消／重試的 Web 文案和動作對應需驗收。回歸 Auth 錯誤提示。 |
| Icon／Image／文字 | `components/ui/icon.tsx` 用 getIconSymbol 與 symbol／size／color，底層 expo-symbols；Image 可用已安裝 expo-image；ThemedText 用現有字體色彩。 | 先核對所需加號、返回、勾選、鉛筆、拖曳、箭頭及各平台 glyph。插圖原始比例，文字操作提供語意與可聚焦。 |

## 4. Native Capability Assessment

實際安裝版本已核對：Expo 58.0.25、Expo Router 58.0.31、React Native 0.88.1、React Native Web 0.21.4、Expo UI 58.0.28、Gesture Handler 3.3.0、Reanimated 4.7.1、Worklets 0.13.0、Safe Area Context 5.11.1、AsyncStorage 2.2.0。

| 需求 | 已有原生／套件能力與元件 | 三平台限制及最小方案 | 驗證／套件 |
| --- | --- | --- | --- |
| Loading | RN ActivityIndicator，Root/AuthStart 已使用。 | Android／iOS 原生，Web 由 RN Web 呈現；首次內容置中，儲存替換導航列右側，不切換 Button Loading。背景重讀保留頁面。 | 實機驗證尺寸、可見性及忙碌語意；現有依賴。 |
| Decimal Keyboard | RN TextInput 的 decimal-pad，Input 已傳遞 keyboardType。 | iOS／Android 鍵盤及小數符依語系與輸入法；Web 鍵盤提示受瀏覽器控制。文字輸入和貼上仍需共同驗證。 | Android、iOS、行動瀏覽器；現有依賴。 |
| Swipe Action | ListItem 的 Gesture Handler ReanimatedSwipeable，加 Web 鍵盤刪除入口。 | 原生實機驗證 swipe、scroll 和右鍵圖示；Web 需複驗快速操作、同步卸載的已知競態及焦點接續。先沿用分組協調，刪除動作做即時防重。 | 三平台及讀屏；現有依賴。 |
| Drag & Drop | Gesture Handler 的長按後啟用 Pan 與 Reanimated 動畫；現有 List 沒有排序 API。 | 手勢限定左把手，垂直拖曳更新插入提示，釋放後更新 Draft。核對觸控、瀏覽器拖曳／捲動及手勢取消，試驗既有 swipe 和 ScrollView 的仲裁。 | 真機／滑鼠／鍵盤及讀屏；已有候選，先驗證，新增依賴未成立。 |
| Bottom Sheet | 現有 RN Modal、ScrollView 與 SafeAreaView，Android 系統 Back 經 onRequestClose。 | 保留跨平台遮罩，核對 Web Escape、iOS 關閉入口、Android 原生返回及焦點復位。Android Modal 內若有手勢需要自己的 GestureHandlerRootView 驗證。 | 三平台；現有依賴。 |
| Alert | 原生 RN Alert；Web showAlert 的 window.alert／confirm。 | 原生可顯示自訂兩鍵；Web 只能用瀏覽器文案，且配對須有一個 cancel。可評估把 Web 的 OK 語意清楚映射到復原／重試並寫明提示。若必須呈現自訂按鈕名稱則需產品決策。通知使用支援的單鍵呼叫。 | 三平台含阻擋對話框與讀屏；尚無新增套件結論。 |
| Android Snackbar | 已安裝 Expo UI Jetpack Compose SnackbarHost，showSnackbar 可指定 actionLabel、long 並回傳結果。RN ToastAndroid 無動作入口。 | Android 專用，iOS／Web 走 Alert。安裝版 Host 公開介面沒有 dismiss，後續呼叫會排隊。評估在 Android 專用檔於 Tabs 生命週期維持通知，使用每則通知替換 Host 並驗證舊 scope 取消、舊回呼失效及無閃動；可行性待實機。 | Expo Go Android、TalkBack、長時段及取代；現有候選，失敗再提交方案。 |
| Navigation Focus／Blur | Router 的 useFocusEffect 及 navigation 事件。 | 用穩定訂閱區分焦點清理和真實失焦，避免 callback 更新、卸載或 Strict Mode 造成錯寫；核對 Native Stack 返回及 Web history。 | 三平台；現有依賴。 |
| Navigation Guard | Router 58 usePreventRemove，Tabs 的 tabPress，Modal 返回 callback；現有 Auth Protected guard 另外維持。 | Stack 移除、切 Tab 和 Modal 需分別接入同一判斷。原生手勢／Back 與 Web browser back 須實測，硬重新整理依規格不保證。儲存鎖不阻擋重名／另存確認 Alert。 | 三平台；現有依賴。 |
| Safe Area | 已裝 Safe Area Context。現有頁面與 Sheet 有 SafeAreaView。 | 避免和 Tab 底部 inset 重複，驗證折角、導覽列、旋轉及 Web viewport。 | Android／iOS 真機、行動 Web；現有依賴。 |
| Keyboard Handling | RN ScrollView、keyboardShouldPersistTaps，必要時評估 KeyboardAvoidingView；Login 已用 handled。 | 驗證 Sheet 可捲動和確認、單位選單、Android resize／Back、iOS 鍵盤及行動 Safari viewport。桌面 Focus 測試只能驗證 Focus。 | 三平台；現有依賴。 |
| Accessibility | 既有 Pressable labels、List 刪除入口、Modal 無障礙模式與 RN accessibilityActions。 | icon-only 操作標籤、焦點復位、忙碌語意及通知宣告。拖曳需可操作的排序替代方案，Web 鍵盤與原生無障礙動作各自驗證。Snackbar／Alert 避免重複宣告。 | TalkBack、VoiceOver、讀屏與鍵盤；現有依賴。 |

能力依實際安裝包的 Expo Router exports、Gesture Handler Pan 原始碼、Expo UI Snackbar TypeScript 及 Android SnackbarView.kt 核對。原生建置及 Expo Go 相容性仍需測試。

- [Expo Router v58](https://docs.expo.dev/versions/v58.0.0/sdk/router/)
- [Expo UI Snackbar v58](https://docs.expo.dev/versions/v58.0.0/sdk/ui/jetpack-compose/snackbar/)
- [React Native TextInput](https://reactnative.dev/docs/textinput)
- [Gesture Handler Pan](https://docs.swmansion.com/react-native-gesture-handler/docs/gestures/pan-gesture/)

## 5. Mock API 與資料一致性

| 風險 | 最小方案與驗收 |
| --- | --- |
| User ID／一對多／原子性 | 由 Auth Session 傳入 userId，服務層讀寫均依 userId 與 recipeId 查核。用單筆 Recipe 聚合及材料快照一次提交，驗證子項 ID／順序和有效性後才替換。頁面共享同一份 Mock 來源。User 切換不得套用上一個帳號的回應。 |
| Soft Delete／Restore／重名 | 只查有效配方決定列表與重名。刪除保留配方與材料，復原保留原 ID、createdAt、順序及關聯，重名按規則補編號。保留一次手動重試與獨立操作 ID，測試最後一筆、重試失敗及連續刪除。僅限制使用者輸入的 30 字。系統編號可超過上限，保留原名，驗證 Edit 可載入超長名稱與保留原值。 |
| 5 秒 Timeout／Idempotency | 儲存用單一 5000ms 設定，超時解除鎖定進 noAdd，保留 Draft。Mock 以使用者與操作 Key 記錄結果，同內容重試沿用 Key，成功回原結果。不同內容使用新 Key，同一 Key 的並行提交需共享同一結果。模擬「UI 逾時後才成功」及重試，避免重複新增。正式未知結果加修改 Draft 的流程待決。 |
| Last Write Wins／舊請求 | 跨裝置產品規則為最後成功完整寫入。Mock 另以操作序號或等價寫入條件拒絕同裝置已被取代的回應／重試。讀取可用請求代次或取消，驗證較慢讀取不能造成 Detail 值回退或離開後錯誤導向。配方原始資料採完整更新。 |
| latestQuantity／Focus | User ID + Recipe ID 的獨立有效值，原始材料用原始數量比例即時計算，只在展示時四捨五入。失焦抓當前有效值，與已保存值比較，非阻塞寫入，失敗背景重試一次。寫入佇列或等價代次需驗證「同一配方新值優先」。通知掛在跨頁存續的範圍。 |
| Edit 單位變更 | 原單位未變保留 latestQuantity；變更時原子重設並讓舊換算操作失效。測試先離開 Detail 寫入舊換算、後由 Edit 換單位，再讓前一操作延遲成功的情境。 |
| 刪除競態／另存 | Detail 重讀回報刪除時停止新換算寫入、回 Index 並刷新。Edit 被刪除維持 Draft，可選另存；確認後新配方及材料 ID、createdAt、重名規則及新 Detail stack。舊記錄維持 Soft Delete。 |
| Draft／跨裝置限制 | 頁面、材料 Sheet 與錯誤返回所需的 Draft 保留在流程記憶體。Mock 可注入延遲、失敗、逾時與外部狀態變動，用來模擬多裝置情境。真實跨裝置取值、RLS、Transaction 及正式 Idempotency 留正式 API。 |

### 本機 Persistent Storage 評估

- 現有 AsyncStorage 2.2.0 可重用。Auth 以 `peipeifang.mock-session` 單鍵讀、寫、刪除。Web 實作用 `window.localStorage`，依 origin、瀏覽器設定檔隔離。Android 安裝包原始碼使用 SQLite 寫入交易，iOS 原生實作管理 manifest 與檔案。已靜態核對，Recipe 持久化尚未實測。
- 最小方案為每位使用者一個具版本的 Recipe 快照鍵。以單次 `setItem` 寫入配方、材料、順序、Soft Delete、latestQuantity 及已完成操作的 Idempotency 記錄。由服務層序列化同一 User ID 的讀改寫，成功後才發布新快照。相同操作 Key 與內容的並行重試共用執行，已完成的重試取原結果。失敗保留先前有效狀態並重新讀取確認，避免盲目覆蓋。名稱可保存使用者輸入的原名與系統編號來源，避免將手打括號誤判為系統編號。
- 單鍵快照可避免業務資料與成功紀錄分開寫入產生部分更新。AsyncStorage 沒有公開跨鍵交易、跨 Web 分頁鎖或 compare-and-swap。此方案以單一 App 執行緒或單一 Web 分頁的服務寫入序列為驗證範圍，跨分頁同時寫入、磁碟／瀏覽器配額與中斷耐久性仍有風險。儲存已清除、Web origin 改變或裝置更換，不承諾保留資料。
- R02 驗證重啟、同 origin Web 重整、登出再登入、兩個使用者隔離及本機讀取失敗。R03／R07 驗證寫入失敗、逾時後晚到成功、重啟後相同操作重試、Soft Delete／排序／latestQuantity 恢復。若現有方案無法滿足規格，先回報限制。正式跨裝置同步、交易與冪等仍留正式 API 階段。

## 6. R01～R08 開發計畫

路徑：下表的 `routes/` 代指提議的 `src/app/(tabs)/recipes/`。建議按原順序執行。每個任務包含基礎錯誤及回歸驗證，後續任務可在前一項 Review 通過及無阻斷缺陷時與實機驗收並行。

| 任務、目標／範圍與依賴 | 元件／預計新增或修改檔案 | 步驟及驗收 | 回歸、真機與風險／阻擋 |
| --- | --- | --- | --- |
| R01 開發準備。依賴已通過理解同步的規格、素材與目前分支。 | 新增 RECIPE_SPEC、RECIPE_R01_REVIEW，更新 DEV_PLAN；盤點所有相關既有元件。 | 逐圖對照；記錄架構、能力、各任務驗收及 Pending。 | 文件差異與基準 TypeScript/lint；真機留各任務。Final Review 已通過，R01 Completed。 |
| R02 Index。R01 已核准。待下一階段指令後建立有效配方清單及空狀態。 | 新增 routes/_layout.tsx、index.tsx、必要的 `src/services/mock-recipes.ts`、`src/types/recipe.ts`、空狀態素材；取代現有 `src/app/(tabs)/recipes.tsx`；視需要調整 Tabs 路由宣告。重用 NavigationBar、ListGroup、Image。 | 焦點重讀、按 createdAt 降冪、排除他人與刪除資料、首次 Loading／既有畫面保留。核對 Index URL、Tabs 與後續入口契約。 | Auth／Route Guard／採購切換與 Sheet；Android Back、iOS Safe Area、Web refresh/back；驗證首次失敗用 noAdd 直接重讀，以及持久化、使用者隔離與失敗讀取。 |
| R03 Add 與材料 Sheet。依賴 R02、單位及表單規格。 | 新增 routes/add.tsx 與按需要共用的 Recipe 表單、材料表單及單位資料；修改 mock-recipes、NavigationBar／BottomSheet 僅在最小介面缺口成立時；重用 Input、Menu、Button、ListItem、Alert。 | 建立初始值、驗證、Sheet dirty close、材料增修刪排序、重名確認、原子性儲存與返回 Index；5 秒逾時及 Draft 保留；相同送出防重。 | 回歸 Login Input、採購 Sheet、Explore swipe、Auth；真機驗證鍵盤／手勢／Back。拖曳仲裁與可及性驗證只阻擋排序。重名超長只阻擋該分支。 |
| R04 Detail。依賴 R02 導覽及原始配方讀取。 | 新增 routes/[id]/index.tsx；修改 mock-recipes，按需要新增純換算函式。重用 NavigationBar、Input、ListGroup、Alert。 | 上焦讀取、按原始值即時換算、極小值／無效值格式、離焦才存、背景重試及被刪除回 Index。 | 複驗 Index、Auth、Tabs、無寫入的 Input Blur；真機切 Tab、原生 Back／手勢、Web history；焦點生命週期、通知跨頁與首次讀取錯誤重試及恢復原 Detail 待實測。 |
| R05 Edit 與另存。依賴 R03 共用表單與 R04 Detail snapshot。 | 新增 routes/[id]/edit.tsx；修改 Detail、表單與 mock-recipes，因應必要的 stack 操作微調 Recipes Layout。 | 以原始資料建 Draft、dirty guard、保留或重設最新數量、處理刪除後另存、新 ID 及返回 Index 的 stack。 | 複驗 Add、Detail 重讀、延遲換算；真機返回手勢／Tab／重發。直接進 Edit 缺 snapshot 仍待決，另驗證系統超長名稱可載入及保留。 |
| R06 Delete＋Restore。依賴 R02 清單、R04/R05 刪除後處理。 | 修改 Index、mock-recipes；按實證需要新增 Android 通知宿主及非 Android 對應入口，維持 Tabs 的跨頁生命週期；重用 ListItem、showAlert、Expo UI。 | 確認後 Soft Delete，復原原位置、名稱衝突及一回手動重試；驗證僅最新通知能操作。 | Chromium 列卸載、焦點、連續 action；Android Snackbar 長時段、無排隊、TalkBack，iOS／Web 按鈕文案。Host 取代及 Web 文案相容性待驗證。 |
| R07 Error／一致性。依賴 R02～R06 基本處理與故障注入。 | 依證實需求新增 Recipe 全頁錯誤畫面及 error 插圖，修改 Recipes Layout／表單／服務。按需更新 APP_ARCHITECTURE、DATA_REQUIREMENTS。 | 驗證讀取／儲存錯誤、noAdd 保留 Draft、舊讀寫／單位重設／另存競態、冪等及逾時；保留 noStart 靜態參考，正式觸發延後。 | 真機複驗全頁無 Tabs 與恢復，Web 返回與重整。驗證首次讀取與儲存共用 noAdd 視覺時各自執行正確重試。正式 API 未知結果獨立保留。 |
| R08 Integration。依賴 R02～R07 核心流程可用。 | 更新 PENDING_TESTS、DEV_PLAN、必要時 ERROR_LOG 與 APP_ARCHITECTURE；需要可重現案例時才新增測試檔，路徑按當時工具定。 | 跑 TypeScript、lint、Expo Web Build、Chromium E2E、故障及多使用者隔離；完成 Auth、採購、共用元件與 Error Log 回歸。 | Android／iOS／行動 Web、鍵盤與讀屏、Light Mode、快速手勢及資料順序。無裝置的驗收維持 Pending。 |

## 7. 待確認、規格差異與實作阻擋

| 性質 | 議題 | 影響 |
| --- | --- | --- |
| 已決 | 產品行為以最新 RECIPE_SPEC 為準，原圖負責視覺。Light Mode Only 延續既有決策。拖曳補圖已收到。 | 原圖的空白預設、舊單位顯示不覆蓋定案規則。拖曳僅剩技術與未指定細節待驗證。 |
| 已決 | 首次讀取失敗重用 noAdd 視覺，直接重讀；使用者輸入最多 30 字，系統編號不計。 | R02／R04 驗證錯誤恢復。R03／R05／R06 驗證命名邊界。 |
| 已決 | 持久化依 User ID，採購 Tab 始終保留名稱，架構沿用 Recipes Stack、現有 Modal 與最小 NavigationBar Loading。 | R02 驗證本機重啟與隔離，後續任務驗證各自寫入與原生能力。 |
| 產品 Pending | 正式 API 逾時後結果未知且 Draft 已更改。 | 正式 API 決策。Mock 先驗證既定的同內容 Key、重試及 Draft 恢復。 |
| 視覺／操作 Pending | Add 開場聚焦、Edit 直達／重整缺 snapshot、拖曳取消／自動捲動及輔助排序。 | 依任務確認細節，保留現有跨模組 Tab 行為。 |
| 技術待驗證 | Snackbar Host 更替、Web confirm 文案與動作、NavBar Spinner slot、Sheet 關閉協調及 Stack／Tab／Back。 | 於 R03／R04／R06 先用現有依賴小範圍驗證。需要更改產品行為或依賴時再 Review。 |
| 流程狀態 | R01 Final Review Approved。 | R02 Ready，等待下一階段開發指令。 |

## 8. 既有錯誤預防與 Review 檢查

| Error Log | Recipe 預防／測試 |
| --- | --- |
| ERR-001 Hydration | 固定 Light Theme，SSR／首次渲染保持相同初始狀態，瀏覽器偏好在兩種模式均測重整與直達。 |
| ERR-002 Placeholder | 逐頁對照標籤、提示、確認文字與單位。 |
| ERR-003 Button Alignment | 頁面外層負責置中，核對 Button 的 alignSelf。 |
| ERR-004 Input Focus | 複驗外框、陰影、失焦、停用及無 Layout Shift。 |
| ERR-005 OTP Focus | 保留原生 Input 焦點行為，驗證選取、貼上、刪除與移動游標。 |
| ERR-006 實機鍵盤驗證 | Decimal Keyboard 與 Sheet 鍵盤用實機驗收，分開記錄焦點與鍵盤。 |
| ERR-007 Expo Tunnel | 沿用已驗證的 Codespaces／Expo Go 啟動方式，開發工具留在環境。 |
| ERR-008 Android 原生文字 | Recipe 使用一般共用 Input，仍複驗原生文字與鍵盤；Auth OTP UI-06 維持待驗收。 |
| ERR-009 Email URL | URL 僅放路由所需的配方 ID，Session、Draft 與敏感資訊留在對應狀態，讀寫均依 userId 隔離。 |
| ERR-010 OTP 重複驗證 | 進入非同步前鎖操作，測試重複點擊、失敗釋放、舊回應及冪等重試。 |

R01 為靜態文件與程式碼盤點，Recipe 功能與三平台真機未開始驗證。既有 Web Tabs 畫面競態列入 R02 回歸，ERR-008 保持原待測狀態。實作後按各任務進行 Codespaces／Expo Go 驗收，阻礙核心操作、資料一致性及後續工作的問題優先修正，其餘待測記入 PENDING_TESTS。

後續依既定順序開發，技術驗證保留在對應任務。R02 尚未開始。
