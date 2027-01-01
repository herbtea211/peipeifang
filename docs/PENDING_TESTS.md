# 配配方｜待實測清單

整理截至 2026-11-23 的驗證狀態，對應 `phase-3/page-development`。下列核取方塊代表尚未完成的實測。記錄結果時，請附上測試 Commit、裝置與系統版本，以及通過或重現的結果。

## 實機啟動與導覽

- [ ] **P1-01／P1-02**　iOS、Android 原生冷啟動、Splash 交接、OTP 倒數及異常後 Session 復原。
- [ ] **P1-03**　iOS、Android 真機下拉更新、靜默失敗、長短清單尾標、滑動刪除及 Detail／Tab 返回位置。登出 R10 的資料端與 Web 行為仍待定案。
- [ ] **P1-04**　iOS、Android 鍵盤與欄位提示、原料 Sheet、捨棄確認、儲存遮罩與 Toast。儲存結果不明 R05-06 保留原安全流程，待產品決策。
- [ ] **P1-05／P1-06**　iOS、Android 驗證換算與返回、Edit 儲存遮罩與 Toast、更新後 Detail／Index 的畫面交接。

- [ ] **iOS、Android**　使用支援專案 Expo SDK 的執行環境啟動 App，確認啟動畫面正常離開，首頁會進入 Login。Android 先前已安裝 Expo Go，連線與執行仍待確認。
- [ ] **iOS、Android**　走過 Login → Verification → 配方，也測試 Verification 返回 Login，並確認 Auth 頁沒有 Bottom Tab。
- [ ] **iOS、Android**　切換配方與採購，分別開啟 Sheet，確認內容對應目前頁面。Sheet 展開時應覆蓋底部分頁並阻擋操作，關閉後可再切換。
- [ ] **iOS、Android**　確認 Safe Area 與系統導覽列不遮住 Bottom Tab 或 Sheet 的關閉按鈕。在 Android 也測試用系統返回鍵關閉 Sheet。

參考 [App 架構](./APP_ARCHITECTURE.md) 與 [開發環境紀錄](./DEV_SETUP.md)。

## Button v4.8

- [ ] **iOS、Android**　確認 Primary／Secondary 的尺寸、標籤與左右圖示，並檢查按壓、停用和 Loading 的配色、動畫與排版。Loading 各驗證一次有文字及純圖示的版型。
- [ ] **iOS、Android**　快速連點，確認 500ms 節流無延後補觸發。只在有效按下時產生一次 Light 觸覺回饋。停用、Loading、節流擋下的點擊及 `haptic={false}` 都不應震動。
- [ ] **iOS、Android**　用 VoiceOver／TalkBack 確認文字按鈕與純圖示按鈕的可讀名稱，以及 Disabled、Loading 狀態。

參考 [Button 規格](./BUTTON_SPEC.md)。

## NavigationBar v5.4

目前元件已實作，尚未接入正式頁面。可在接入畫面或 Sheet 後，用父層實際的 `scrollY` 驗證。

- [ ] **iOS、Android**　確認頂部 Safe Area、24 × 24 的圖示與觸控範圍、標題置中與單行省略。隱藏標題或左右圖示時，保留原本的排版空間。
- [ ] **iOS、Android**　確認不可捲動或 `scrollY <= 0` 時為 96，`scrollY > 0` 時為 44。快速來回捲動時，動畫從目前高度續接，下方內容跟隨且不重疊。換頁與返回時，確認高度依各自頁面的捲動位置決定。
- [ ] **iOS、Android**　左右圖示各自驗證點擊、未設定、隱藏與 Disabled。確認 Disabled 不觸發回呼，按下也沒有額外動畫或 Haptic。

參考 [NavigationBar 規格](./NAVIGATION_BAR_SPEC.md)。

## Input v5.3

目前元件已實作，尚未接入正式頁面。

- [ ] **iOS、Android**　實測單行輸入、文字與 Placeholder 對齊、游標與選字，以及複製、剪下、貼上。確認 Focus 邊框與陰影、前後尺寸一致，Android 沒有非預期的原生底線或文字偏移。
- [ ] **iOS、Android**　實測 `maxLength`、鍵盤類型、自動聚焦、密碼遮蔽與送出事件。特別留意 Android 安全輸入搭配 email 或電話鍵盤，以及 iOS 電話鍵盤的原生送出限制。
- [ ] **iOS、Android**　檢查 Disabled 不可編輯、不彈出鍵盤、無陰影，右側圖示灰階且無法觸發動作。正常狀態下確認圖示有回呼時可點擊，無回呼時只顯示，隱藏時保留 24 × 24 空間。
- [ ] **iOS、Android**　確認一般與錯誤提示能換行，未提供提示時不佔空間，錯誤只改變提示文字顏色。

參考 [Input 規格](./INPUT_SPEC.md)。

## ListItem v1.23／ListGroup v1.9

### 已知缺陷與操作限制

- **P1-02**　收合時向右拖曳可能誤觸 onPress。拖曳沒有產生 click 時，Ref 也可能擋住下一次沒有 onPressIn 的 DOM 啟動。快速滑動與點擊收合有偶發誤觸，固定時序複測通過。
- **P1-03／P2-02**　Chromium 刪除並卸載列後，焦點回到 BODY，再按 Tab 可到下一個刪除入口。以滑鼠點擊滑動按鈕而父層保留資料時，焦點可能留在已遮住的按鈕。鍵盤刪除且保留資料時，焦點與按鈕提示仍維持。

### 套件相容與升級後重驗

- **P1-01**　Gesture Handler 3.3.0、Reanimated 4.7.1、Worklets 0.13.0 的 Web 收合工作可能在父層卸載展開列後更新已移除的 handler。刪除回呼保留雙重排程以先開始收合。外部提早卸載仍可能報 No handler for tag，重複啟動也可能執行多次回呼。見 [Issue #4680](https://github.com/software-mansion/react-native-gesture-handler/issues/4680) 與 [上游修正 #4682](https://github.com/software-mansion/react-native-gesture-handler/commit/2edcc620670d4bda5217dc78df6d1d97122d88ae)。
- [ ] Expo 相容版本包含上游修正後，使用原始 close()／onDelete() 對照重測同步卸載、保留資料與外部卸載。驗證通過後移除 Web 雙重排程。

### 尚未實際驗證

- [ ] **iOS、Android**　用原生觸控驗證動畫中斷、反向滑動、同組互斥、垂直捲動、Divider 厚度與系統字體縮放。確認 P1-02 的兩個 Ref 是否都需要。
- [ ] **VoiceOver、TalkBack**　確認自訂刪除 Action，特別是四種回呼組合、展開及收合動畫期間的可用性，以及裝飾 Icon 的閱讀順序。
- [ ] **Web 螢幕閱讀器、Safari、Firefox、實機行動瀏覽器**　驗證焦點順序、刪除、列卸載後的焦點接續、手勢與垂直捲動，並複驗快速操作。Gesture Handler Pressable 的無障礙啟動能力也尚未完整驗證。
- [ ] **Android Modal**　正式將 List 接入 Sheet 時，以 Modal 內的 GestureHandlerRootView 驗證原生 Swipeable。Web 在臨時展示已驗證可滑動。
- [ ] **正式頁面**　複驗資料更新、重新排序和切換回呼時的群組協調。Chromium 的臨時展示已驗證這些基本流程。

### 既有回歸測試發現

- [ ] **Chromium Tabs**　修改前後均觀察到，從配方切換採購時，路由與選中 Tab 已更新，但 Accessibility Tree 仍顯示配方，採購按鈕可能被重疊畫面擋住。直接載入採購路由可正常開關 Sheet。另行排查分頁畫面切換。

### 後續優化

- Icon 名稱型別、Divider 透明度與次要文字尺寸統一議題見 [開發計畫](./DEV_PLAN.md)。45% 保留為列內 Flexbox 上限。
- 專案的 lint script 為 expo lint。尚未有 ESLint 設定或本地 ESLint 依賴。本次以暫存 Expo SDK 58 flat config 檢查 src，專案正式設定另行決定。

參考 [List 規格](./LIST_SPEC.md)。

## Menu

- Code Review 後的 Chromium 回歸確認，DOM 無 aria-pressed、aria-selected。Accessibility Tree 呈現按鈕及停用狀態，選取狀態僅有視覺呈現。完整 Web 選單語意留待 Button 整合。
- [ ] **iOS、Android 觸控範圍**　自然列高約 26 pt，低於 iOS 44 pt、Android 48 dp 建議值。以實機驗證觸控，再於視覺調整時重新評估。

- [ ] **iOS、Android**　驗證觸控按壓、停用及選取狀態、系統字體縮放、陰影與分隔線。使用 VoiceOver／TalkBack 驗證按鈕名稱、選取、停用語意及啟動行為。
- [ ] **Safari、Firefox、實機行動瀏覽器及 Web 螢幕閱讀器**　驗證按鈕名稱與狀態、鍵盤順序、焦點描邊以及 Enter／Space。Chromium 的 DOM 與 Accessibility Tree 只涵蓋瀏覽器自動化。
- [ ] **Button 整合後**　驗證收合先於回呼、停用項目不收合、方向鍵與焦點移入／還原。

參考 [Menu 規格](./MENU_SPEC.md)。

## Alert — Reuse Native API

- [ ] **iOS、Android**　實測預設、單鍵、雙鍵、三鍵、cancel／destructive 與原生回呼。Android 複驗 cancelable 和 onDismiss，iOS 複驗 userInterfaceStyle。
- [ ] **Safari、Firefox、實機行動瀏覽器**　測試原生 alert／confirm、按鈕順序無關的回呼、對話框抑制行為與不支援情境。
- [ ] **Accessibility**　使用 VoiceOver、TalkBack 和 Web 螢幕閱讀器確認原生對話框的宣告、焦點與按鈕操作。

參考 [Alert 規格](./ALERT_SPEC.md)。

## 正式頁面接入後

- [ ] **P2-04**　NavigationBar 接入 `ScrollView` 後，檢查持續捲動是否造成不必要的重新渲染。
- [ ] **iOS、Android**　Bottom Sheet 接入正式表單後，確認鍵盤開啟時仍可操作內容與關閉按鈕。

## 主題與原生環境

- [ ] **iOS、Android**　分別在系統淺色、深色下啟動 App，並於執行中切換系統主題，確認 Root Layout、底部分頁和 Sheet 始終維持淺色（P2-01 Light Mode Only）。
- [ ] **iOS Simulator**　若使用模擬器，複驗開發環境紀錄中尚未排查的 `xcrun simctl` 啟動問題。

## 已完成的驗證

- Expo Web 已實測登入與驗證導覽、配方／採購切換，以及兩個 Bottom Sheet 開關和遮罩。
- Expo Web Hydration Mismatch 已在 Chromium 的淺色與深色重新整理流程複驗，使用者也已在 Codespaces 確認修正。詳見 [ERR-001](./ERROR_LOG.md#err-001expo-web-hydration-mismatch)。
- Button 已在 Web 驗證尺寸、按壓配色、節流、Loading 與無障礙狀態。iOS 和 Android 打包已通過。
- NavigationBar 已在 Web 驗證標題排版、圖示互動、捲動臨界值、高度動畫中斷與內容跟隨。
- Input 已在 Web 驗證受控輸入、`maxLength`、密碼遮蔽、Focus、Disabled、圖示回呼與提示文字。元件測試使用臨時頁面。
- List 已在 Chromium 驗證原生單行省略樣式、滑動展開、同組收合、跨組獨立、點擊收合及刪除，並驗證 Tab 聚焦、Enter 與 Space。
- P1-03 已用同一套 Chromium 操作流程對照修改前後，驗證刪除按鈕的焦點提示與隱藏、Tab／Shift+Tab、Enter／Space、無指標 DOM 啟動，以及父層移除或保留資料時的刪除。固定時序也複驗同組收合、跨組獨立與展開後點擊收合。
- Menu 已在 Chromium 以 360、768 px 驗證容器寬度、分隔線、空群組、長文字省略、四種文字狀態、按壓背景、停用回呼、Tab／Shift+Tab、可見焦點、Enter／Space、無指標 DOM 啟動與 Accessibility Tree。
- Alert 已在 Chromium 實測預設、單鍵及雙鍵原生對話框、交換雙鍵順序，以及不支援情境發出警告且不執行回呼。iOS／Android 參數原樣轉發以 mock 驗證，原生對話框待實機測試。

## Mock Auth

- Chromium 已驗證 Session 初始化與恢復、未登入與已登入的直接路由、登出後返回、Email 格式與清除、OTP 錯誤與過期、重發、回到 Login 的 Email 保留與請求限制、Google／Apple 成功流程，及社群按鈕的按壓和停用。
- 社群取消與失敗以獨立 Mock 服務測試驗證。正式 Provider 介面與原生實機的系統自動填入留待對應階段。

- [ ] iOS／Android 實機複驗啟動、品牌圖示、鍵盤、OTP 貼上及系統自動填入、Session 恢復及登出。
- [ ] Safari、Firefox、行動瀏覽器及實際螢幕閱讀器驗證 Auth 導覽、焦點與錯誤訊息。
- [ ] 正式登入、OTP 失效機制與權限驗證見 [Auth 規格](./AUTH_SPEC.md)。

### Auth Code Review 回歸

- Chromium 注入儲存錯誤，驗證 Session 讀取失敗、損壞 JSON 或資料結構不符時進入 Login。Email、Apple、Google 寫入失敗後可重試。清除失敗保留 Session、顯示提示並可再次登出。
- Chromium 驗證 Verify 網址無 Email，重整未完成驗證回登入。Mock 服務測試驗證保存鎖定、一次性使用、保存失敗重試及新 Challenge。
- 隔離 Chromium 測試版注入社群取消／失敗、重發失敗與延遲登出，驗證畫面反應及登出按鈕停用。
- [ ] Start 的原生不定進度 ActivityIndicator 與水平 Progress Bar 設計稿的差異待 UI 驗收。
- [ ] 原生實機複驗儲存異常、Auth 跨平台操作及焦點。

### Auth UI 第一輪驗收

- [ ] iOS／Android 實機確認共用 Input 的圓角邊框與陰影、Verify 游標底線及退焦樣式。
- [ ] iOS／Android 與行動瀏覽器確認進入 Verify、重發成功及手動點擊時，是否實際彈出原生數字鍵盤。桌面 Chromium 僅驗證焦點。iOS Safari 可能限制非使用者操作引發的鍵盤。
- [ ] 實機複驗 OTP AutoFill、系統鍵盤關閉後重新喚起，以及螢幕閱讀器回饋。

- [ ] **UI-06／Android Expo Go**　輸入 12，確認只顯示六格數字、原生小字不再重疊。複驗原生數字鍵盤、AutoFill 與無障礙操作。opacity: 0 為待驗收方案，重疊原因尚未確認。

## Recipe R02

- [ ] **Android／iOS**　實機確認首次進配方、切換 Tab、系統返回或 iOS 返回手勢、Safe Area、長清單捲動及長名稱。
- [ ] **Android／iOS**　使用隔離的測試快照確認 App 重啟後保留、使用者隔離及登出再登入，並測試首次或 Focus 重讀失敗、noAdd 隱藏 Tab 及重試恢復（P09）。
- [ ] **Android Expo Go**　驗證仍適用的配方通知使用原生 Snackbar Long，並確認 TalkBack 宣告及顯示位置。讀取重試耗盡時依 P09 顯示 noAdd。R06 另驗證通知動作及原生佇列。
- [ ] **iOS、行動 Web 與讀屏**　驗證原生 Alert、重試文字按鈕、列表與導覽可及性及焦點。

## Recipe R03

- [ ] Android／iOS 實機對照圖稿驗收「新增配方 → 新增材料 → 新增原料 → 確認」。核對欄名、人份／克、確認狀態，以及原料附加後保留配方草稿。
- [ ] 驗證新增配方與新增原料數量初始空白、空白時無法儲存或確認。從現有配方的編輯頁新增原料也應為空白；編輯既有內容仍帶入原值。清回初始空白且無其他變更時不提示捨棄。
- [ ] Android／iOS 實機確認 Decimal Keyboard、材料 Sheet Safe Area、鍵盤避讓與單位選擇。
- [ ] Android 系統返回、iOS 返回手勢與原生 Alert 驗證 Add／Sheet 的取消、捨棄及儲存期間鎖定。
- [ ] Android／iOS 對照圖稿驗收新增配方「返回／繼續編輯」與新增原料「關閉／繼續編輯」提示。繼續編輯保留草稿；關閉原料只捨棄該 Sheet 草稿；直接離開未修改的表單時不提示。
- [ ] Android／iOS 實機驗證長按拖曳浮起、插入線、左滑、列表捲動和 VoiceOver／TalkBack 的移動與刪除動作。行動 Web 另驗證觸控手勢與輔助操作。
- [ ] Android／iOS 實機驗證保存成功後重啟仍可讀取、儲存逾時與中斷依 P12／P17／P18 驗收：未知結果維持鎖定並依原識別確認，重啟正常載入。跨 Web 分頁同時寫入與裝置儲存耐久性仍有 R01 已知限制。

## Recipe R04

- [ ] Android／iOS 核對詳情與編輯的製成單位「人份」，包括編輯下拉選單。既有 `份` 資料照常換算、選取及儲存，原料單位 `g` 依圖稿顯示。
- [ ] Android／iOS 實機驗證 Detail Decimal Keyboard、Safe Area、原生返回與手勢、切換 Tab、開啟對話框／Sheet、切到系統背景，確認可控的離開意圖依 P10 在導覽前保存有效新數量，系統背景切換不保證完成寫入。
- [ ] Android／iOS 實機驗證切回 Detail 及重新啟動後讀取已持久化的 latestQuantity。故障注入驗證 P10／P11：離開前以 Spinner 鎖定，確認失敗時自動重試一次，仍失敗時保留輸入及原離開意圖並提供「重試」與「放棄儲存」。驗證單次續行和錯誤入口的讀屏行為；結果未知依 P12 保持鎖定。
- [ ] 原生驗證配方已刪除的返回流程及帳號切換時舊通知不顯示。跨 Web 分頁及正式 API 同步維持 R01 界線。

**舊 R04 實測基準（Chromium）**：曾驗證失焦後非阻塞寫入、背景重試及失敗通知。此結果保留作回歸對照，現行驗收依 P10／P11／P12。

## Recipe R05

- [ ] Android／iOS 實機驗證 Edit 的原生鍵盤、返回手勢、Dirty Guard、材料 Sheet、拖曳及讀屏。保留長材料清單於整體試用複驗。
- [ ] 原生驗證儲存鎖定、確認失敗後的 noAdd 草稿恢復、App 重啟後資料、重名及另存 Alert。驗證另存後返回 Index 且無舊的編輯或刪除路由。
- [ ] 原生及行動 Web 驗證直接進入 Edit、缺少原始快照、P05 無效 ID 返回堆疊與通知、帳號切換及持久化競態。跨分頁與正式 API 的界線沿用 R01。


## R06｜配方刪除與復原

- [ ] Android／iOS 真機：Index 左滑、垂直捲動、點擊、返回，以及 TalkBack／VoiceOver 的刪除操作。
- [ ] Android Expo Go：Snackbar Long、動作及原生排隊。交錯多筆刪除、復原／重試與其他仍適用的配方通知，核對順序、動作、顯示位置及 TalkBack，確認登出或切換帳號後舊通知不再執行。
- [ ] Android／iOS 真機：確認／取消 Alert、刪除及復原成功（P07 無額外復原成功通知，配方回原排序）、首次失敗後重試、再次失敗僅通知；iOS 另驗證取消角色及 VoiceOver。
- [ ] Android／iOS 真機：背景切換、App 重啟後的刪除與復原持久化、帳號隔離，以及長清單手勢。Android Metro Export 只驗證打包。
- [ ] Safari／Firefox／行動瀏覽器：原生 dialog 操作、左滑及鍵盤入口，另以實際螢幕閱讀器驗證操作。


## R07｜錯誤與資料一致性

R02～R06 既有清單保留先前實作的回歸記錄。涉及舊背景讀取、Blur 儲存及逾時的判定，以本節的 配方 P08～P28、P30 及 Auth P29 的對應目標驗收為準。

- [ ] P08／P10 實作後複驗 ERR-014：確認 Detail 草稿在單位或版本變更時的呈現與寫入。覆蓋單位變更、A → B → A、刪除／復原、相同版本背景更新，以及離開時服務所收到的版本。
- [ ] Android／iOS 實機複驗讀取與儲存失敗時的導覽、保留 Draft、原生返回及重新取得焦點。Snackbar 佇列、原生 Alert、手勢與無障礙沿用既有待驗收項目。

**已實測基準**：Chromium 已重現 ERR-014 與既有 Dirty Guard 接受 Back 後的 Forward 限制。Node 已重現逾時後晚寫入及同鍵回放，並驗證底層佇列無法等待 UI 交接。這些結果用於後續驗收。

**R07-1 已通過**：Chromium 頁面讀取、逾時、重試與操作鎖，F04 刪除／復原晚回應回歸，Node 受控寫入逆序，Expo Web Build 與 Android Metro Export。

**尚未驗證及永久回歸**
- [ ] Android／iOS 真機確認返回手勢、NavigationBar／Bottom Tab、Skeleton、Reduced Motion 與 TalkBack／VoiceOver。Android Metro Export 只驗證打包。
- [ ] Safari／Firefox 與行動瀏覽器回歸頁面讀取鎖、同文件歷史及無障礙。
- [ ] R07-1 永久回歸（P08／P09／P14、頁面讀取的 P16／P17）：Index、Detail、直達 Edit 驗證 Skeleton、Reduced Motion、讀屏、隱藏舊內容與導航鎖。每次讀取或重試 5 秒，驗證逾時、晚回應失效、每輪最多兩次及手動重試開新一輪。noAdd 隱藏導覽列，P04／P05 維持。

- [ ] P23／F04 永久回歸：故障注入晚到的刪除／復原 ACK、較新 Focus、重疊寫入、確認讀取失敗與逾時、卸載及換帳號。核對常規寫入不多讀、noAdd Retry 不重送寫入、讀取完成才解鎖。
- [ ] R08 F02：精準驗證同步鎖建立後到 Router Guard 註冊前的返回時序，以及 Android／iOS 原生返回和手勢。

**永久回歸與後續階段待驗證**
- [ ] R07-2（P12、其餘資料操作與 Auth 的 P16～P19）：重用 R07-1 適用的設定，驗證每次呼叫或重試 5 秒、寫入晚回、同鍵確認／冪等、查詢逾時及 Auth 的 Unknown 鎖定。換算證據與交接依 P27 留至 R07-3。重啟正常載入，不恢復未決資料操作。
- [ ] P10／P11／P15／P20：離開前單次續行、失敗對話框被關閉後仍有處理入口、無效輸入不寫、來源鎖與目的頁就緒銜接。Android／iOS 原生返回及手勢、Web Back／Forward、取消與 URL 一致性。
- [ ] R07-2：故障注入延遲提交、晚 ACK、查無紀錄、查詢逾時、晚 ACK 與同鍵查詢競爭。確認最多續行一次、無重送、歷史紀錄不覆蓋新資料、背景仍鎖定、換帳號或卸載後 callback 失效。
- [ ] P24：驗證有效／無有效 Session、兩次讀取失敗或逾時、手動新輪次、晚回應失效、啟動阻擋期間不能登入。
- [ ] R07-2 Step 2：補驗原生 once 路由失焦／返回。Chromium 直達 Edit → 採購 → 配方，原同帳號表單無重讀，仍可編輯及儲存。受控對照仍可重現 wrapper 的 canInteract 為 false；有效配方表單操作走 RecipeForm 自己的控制。
- [ ] Step 6 Auth 永久回歸：保存前逾時、提交後遺失回應、同帳號不同 Attempt ID、遲到回應、單次導覽與兩頁固定 Web 確認入口（P25-E）。
- [ ] Step 6 F01 永久回歸：注入確認提示同步例外、查詢拒絕及發布前準備例外，核對原鎖、確認入口、單次寫入、單次續行及失效回呼。
- [ ] Step 6 F03-A（Deferred，P29）：正式 Auth 整合時注入 Session 寫入永久等待及舊寫入遲到，驗證登出、清理、後續寫入與 OTP reservation 可恢復，且新 Session 不被舊寫入覆蓋。Mock 已重現阻斷，獨立唯讀查詢仍可執行。
- [ ] Step 6 F03-B（Deferred，P29）：正式 Auth 整合時注入失效嘗試已持久化、補償清理失敗及重新啟動，驗證 Session 有效性、撤銷狀態與持久化一致性，確認 Startup 拒絕已失效結果。Mock 已重現 Startup 可讀回該筆 Session。
- [ ] 正式上架前須完成 [P29](./AUTH_SPEC.md#p29session-儲存恢復) 的 F03-A／B。跨 JS runtime 原子操作及一致性驗證維持待辦。
- [ ] Step 6 原生待驗證：Android／iOS Startup／Auth Gate、Alert 生命週期、切換背景、返回手勢、軟鍵盤、OTP AutoFill 與 VoiceOver／TalkBack。Web 桌面模擬無法代替實機鍵盤測試。
- [ ] P24-A：Android／iOS 實機核對既有版面、Spinner、錯誤與重試；Chromium 已驗證 280px 窄畫面、兩次失敗或逾時維持 Gate、手動新輪次及舊回應失效。
- [ ] R08｜P30（Not Verified）：逐項驗證原生 Alert 正常顯示、拋錯與未呈現時的頁內確認、窄螢幕、兩入口競爭、舊回呼、Spinner 與 Unknown 新一輪；卸載、失焦或換帳號後不得續行。Node 已注入同步拋錯、靜默未呈現及重複回呼。
- [ ] R08｜P25／P25-A 原生 Alert（Android／iOS，Not Verified）：逐項驗證 Add、Edit、Save As、Delete、Restore、Login、Verification。確認原生標題、單一確認鍵、Android 返回鍵、iOS／Android 返回手勢與外部點擊；背景／恢復、失焦／重新取得 Focus、卸載、Session 失效與換帳號後的提示和過期回呼行為。
- [ ] R08｜原生 Alert 持有操作鎖；按下確認後驗證 Spinner、每次查詢獨立 5 秒、逾時或拒絕後可重新確認，快速重複操作不重送寫入。晚到的可靠結果在按下前不得導覽或通知，按下後優先採用仍有效的證據；Auth 僅有寫入 ACK 時，仍須核對目前 Session。
- [ ] R08｜VoiceOver／TalkBack：驗證標題朗讀、唯一按鈕可取得焦點並操作、確認期間 Spinner 可辨識、重提示時焦點正確，且無法使用讀屏或返回操作繞過原鎖。
- [ ] P26：真正的終局衝突依核准規則保持 Unknown 並鎖定，重啟依 P18；恢復機制於正式 Supabase 階段重新評估。
- [ ] Step 4 F03：追蹤來源 Stack 攔截釋放、dispatch、目的頁 Focus 註冊及畫面提交之間的精準事件時序，及 Web Save As 從 Index 跳 Detail 的瞬間交接。
- [ ] Step 4：Android／iOS 實機驗證 Recipe Form Unknown Alert、返回及手勢、前背景切換、讀屏與 Spinner 交接；查核原生導覽守衛時序及 Session 切換。
- [ ] Step 5：Android／iOS 真機驗收 Index Unknown Alert、確認時 Spinner、背景恢復、返回手勢及通知生命週期。依 P28 保留過期刪除週期安靜更新的回歸，另驗證原生失敗通知的重試意圖失效及唯讀重試。
- [ ] R07-3／P27：驗收 Quantity 原操作識別、成功／失敗收據、原子保存、相同值、revision 分工、Unknown 再確認與導覽交接。
  - 資料層切片：驗收 keyed 寫入、唯讀成功收據、原子保存、相同值、同鍵回放及 revision 防護。
  - 失敗證據切片：驗收同一次寫入明確未開始且其結束後唯讀確認原鍵不存在、查無收據仍可能 Unknown、儲存拒絕／逾時、晚回執，以及兩種到達順序的證據衝突。
  - Detail 成功路徑：驗收等價／無效輸入不寫、儲存後單次回到清單／進入編輯／切換 Tab、來源鎖及目的頁資料與畫面就緒。Web Back／Forward 及原生返回與手勢須分平台驗證。
  - 失敗與 Unknown 狀態：驗收已確認失敗才自動重試一次、手動重試開啟新一輪、放棄只適用於已確認失敗、Unknown 只能以原觀察器唯讀確認、單次終局及焦點／Session 失效防護。
  - Detail 結果介面（P25-F）：驗收 Web Confirm true／false／被抑制、固定入口及窄螢幕、終局只續行一次、確認失敗後重試或明確放棄、目的頁就緒後解除交接鎖。
  - 原生待驗證：Android／iOS Alert 及固定入口互斥、Alert 未能呈現時的備援、讀屏、原生返回／手勢、前背景與 Session 切換的舊回呼失效。
  - P20 已知 Web 限制（Product Owner 接受為非核心阻擋）：瀏覽器 Back 從 Edit 或採購恢復 Detail，修改有效數量後，再按仍有歷史項目的 Forward 可能離開 Detail 而未儲存。待後續依 Expo Router 版本重驗，隔離原型未採用。
- [ ] P25-B～D：驗證瀏覽器 Confirm 的 true／false 與被抑制行為、原操作按鈕重新開啟 Confirm，以及刪除／復原 Confirm 回傳 false 後，Index 的「重新確認結果」按鈕只重新開啟 Confirm，保留原鍵、參數及鎖，確認後更新資料及畫面才移除按鈕並解鎖。P25-D-1 按鈕位於 NavigationBar 下方固定區域；保留窄螢幕、空清單及長清單回歸。驗證單次續行及無寫入重送。
- [ ] P13／P21／P22：原生 Snackbar、FIFO、同 Session 執行前重驗、跨帳號清除、當前錯誤處理不排在自身後方。可操作 Snackbar 的平台在 Sheet 開啟時保留 Draft，關閉後執行，無額外入列通知。
  - R07-4 第一切片：驗收 Android Snackbar Undo／重試的實機入口，Index 就緒前保留意圖，原操作及後續畫面完成後依 FIFO 執行，略過過期週期，Session 切換後清除。
  - R07-4 跨頁切片：驗收非 Index 通知動作在目前資料操作、目的頁就緒與 Sheet 草稿提交後自動執行。同配方重試刪除以外的背景操作不觸發導覽。
  - R07-4 背景操作恢復（P25-G）：驗收全螢幕 Modal、Unknown 原鍵唯讀確認、前置／後置各自重讀、防重入、Session 失效、保留原網址與草稿。Android 實機 Snackbar／Modal、硬體返回、鍵盤焦點與讀屏待驗證。
  - R07-4 同配方重試刪除（P28-A）：覆蓋 Detail／Edit 草稿、Sheet 等待、確認前維持鎖定、確認後單次回清單及清單讀取失敗後重讀。核對無多餘的捨棄提示或換算寫入、復原通知在清單就緒後才顯示、第二次確認失敗僅通知一次，及 Unknown／過期週期／Session 失效不觸發成功導覽。
  - R07-4 同配方復原通知：於目的 Index 讀取期間外部復原，清單需顯示配方且不發過期通知；清單已就緒但發布前查核讀取失敗或逾時，須解除操作鎖、不重送寫入或顯示復原通知。

**已驗證基準**（[7c47dd6](https://github.com/herbtea211/peipeifang/commit/7c47dd6cbfeaaaef6d6aa7510aff416e2e1e15dc) 的 Recipe 功能）：獨立 Chromium 透過注入通知入口及延遲／失敗讀寫驗證 P28-A 的 Detail／Edit、第二次確定失敗、Unknown、Session 切換、目的頁讀取期間復原及發布前查核失敗。跨頁 Sheet、FIFO 及通知回歸通過。Android／iOS Expo export 通過；原生通知呈現、返回、焦點及讀屏為 Not Verified，延至本輪產品開發改善後。R01～R08 已經 PO 核准條件式結案，最終驗收基準為 [d4dd1dae3bc16d1306e966849101109494ea0ad0](https://github.com/herbtea211/peipeifang/commit/d4dd1dae3bc16d1306e966849101109494ea0ad0)。同版選測及原始輸出分別見 [正式結案報告](https://chatgpt.com/space/page_91484c0ae4fc81918e2b71c000461d18)與[回歸原始輸出](https://chatgpt.com/space/page_5d8acb7d26b48191859c90bec5c0a74e)。基準歷史證據與最終版選測分開記錄，既有待驗及正式上架阻擋項目保留。

**平台無法保證**：背景切換、系統終止、Web 重整及關頁可能中止非同步流程；驗收應記錄觀察，重啟依 P18 正常載入。

## P1-01／P1-02｜Startup 與 Mock Auth

- [ ] Android／iOS 正式模式安裝後錄影驗證啟動底色、圖像位置與大小、閃白、轉場、不同裝置與冷／暖啟動。
- [ ] Android／iOS 驗證從 Loading 到 Unknown 終止的 Modal、返回防護、原生鍵盤、OTP 貼上與自動填入、完整 App 重啟後的 Session。Web 對應重啟行為另驗。
- [ ] 保留 P29 F03-A／F03-B 正式上架阻擋與跨執行環境一致性待辦。

## BUG-012｜原料拖曳排序

- [ ] Android／iOS 實機（Not Verified）：Add／Edit 長按 300 ms、一次震動、列浮起與讓位、長清單雙向邊界捲動與落點、滑動刪除及編輯互斥、硬體／手勢返回、取消後解鎖。核對拖曳中按鈕外觀、單筆隱藏把手，以及正式儲存前後的資料順序。

## BUG-016｜採購雙滾輪與數量精度

- [ ] Android／iOS 實機（Not Verified）：核對成品數量 Dialog 的兩欄邊界、快速連續捲動、0.0 禁止確認、取消／硬體返回、開啟已有選擇且取消不改值、讀屏及不同螢幕尺寸。回歸配方輸入、換算、採購成品獨立數量與原料顯示。

## BUG-007｜Bottom Bar 按壓回饋

- [ ] 下一輪 PO Android 實機（Not Verified）：配方及採購 Tab 在選取與未選取狀態的原生 Ripple 半徑為 28 dp，確認動畫、顏色、透明度及整個 Tab 的點擊範圍。iOS 原生按壓回饋待複驗。

## BUG-002｜第三方登入圖示

- [ ] 下一輪 PO Android／iOS 實機（Not Verified）：核對不同像素密度的 Apple 與 Google 圖示清晰度、原有 48 dp 圖像框、位置及第三方登入按壓回饋。

## 第二輪 PO 修正｜補充實機驗收

- [ ] BUG-003／004／005：核對導覽列文字比例、左右 28 dp 圖示及點擊、一般／收合狀態、Disabled／Loading，以及啟動／清單空白與錯誤插圖比例。已知收合高度維持 44 dp，觸控區 48 × 44 dp，尚未達 48 × 48 dp。
- [ ] BUG-006／017／018：無可選配方時停用採購新增。選兩項並各自調整數量，點勾勾取消一項時保留另一項數量且不開啟選擇器，取消末項後停用生成。無同名原料時生成並重開清單核對資料；同名原料彙整待定案。
- [ ] BUG-008／009／010／011／013／014／015：核對配方及原料必填提示、原料 Sheet 滑入滑出及名稱聚焦後鍵盤、單位選單定位／獨立捲動／外點收合／間距，並選「倍」核對儲存及重開顯示。
- [ ] BUG-019／020：核對採購改名雙入口、原生鍵盤收合、置中 80% 欄位、防重複提交，以及採購 Index 左滑刪除、取消、原生提示與復原、末筆空清單和重啟後的資料與順序。
