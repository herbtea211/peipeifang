# 配配方｜Auth 規格

## 已確認的登入方式

- Google Login
- Apple Login
- Email OTP
- Persistent Session（持續登入）
- 合併 Login／Register 流程

## 目前階段｜Mock Auth

Page Integration 期間，所有登入方式均採用 Mock 實作。使用假使用者資料及模擬登入狀態，驗證登入、登出、登入狀態恢復與頁面跳轉。Auth 資料模型依頁面開發逐步確認，並同步記錄到 [資料需求文件](./DATA_REQUIREMENTS.md)。

本階段不串接真實 Google OAuth 或 Apple Login，不實際寄送 Email OTP，也不申請付費服務或加入 Apple Developer Program。

## Production Release Checklist

以下項目均尚未實作或驗證，皆為正式上線的 Release Blocker。

- [ ] 串接 Supabase Auth。
- [ ] 串接正式 Google Login。
- [ ] 申請 Apple Developer Program（US$99／年，以申請時官方價格為準）。
- [ ] 串接正式 Apple Login。
- [ ] 設定正式 SMTP 郵件服務。
- [ ] 串接正式 Email OTP。
- [ ] 實作正式 Session 保存、恢復及 Token 更新。
- [ ] 依 [P29](#p29session-儲存恢復) 完成 F03-A 與 F03-B 的故障注入驗收。
- [ ] 實作正式登入狀態及身分驗證。
- [ ] 驗證登入失敗、取消、Session 失效及登出流程。
- [ ] 確認正式環境無法透過 Mock Auth 繞過身分驗證。
- [ ] 驗證資料存取權限及 Supabase RLS。
- [ ] 完成正式跨平台登入測試。

## 正式環境安全規範

Mock Auth 僅限開發及測試環境使用。正式營運環境必須停用 Mock Auth，假使用者資料及模擬登入狀態不得作為有效的身分驗證憑證。

正式 Auth 完成且上述 Release Blocker 全數通過前，不得對外提供正式營運服務。

## Page Integration 實作

- Start 使用提供的啟動插圖及不定進度指示器。依 P24／P24-A，使用共用讀取輪次，每次等待 5 秒且首敗自動重試一次。兩次失敗時停用 Spinner，保留 Auth Gate，顯示「無法讀取登入狀態」及「重試」；手動重試開新輪。成功讀取並確認有／無有效 Session 後，才啟用 Expo Router Protected Routes。
- Login 以共用 Input 和 Button 輸入、清除、驗證 Email。Apple／Google 按鈕模擬成功，不開啟外部驗證。相同正規化 Email 對應同一測試使用者，各社群來源使用不同固定 ID。
- Verify 使用單一原生 TextInput，視覺分成六格。支援數字、貼上與平台提供的 OTP 自動填入。固定碼 123456，六位即驗證。驗證時檢查 15 分鐘到期，重發需等待 15 秒。同一 Email 的請求限制保存在共用 Mock 服務，返回登入後仍適用。
- Auth Context 提供目前 Session、初始化、登入與登出。AsyncStorage 只保存 Mock Session，是一般 Mock Data 不持久保存的例外。OTP 請求與驗證中的 Email 保存在記憶體。配方頁暫時提供登出測試入口。
- 前端路由保護套用至配方與採購分頁。Mock 使用者與 Session 只能用於開發／測試。

## P1-02｜登入與驗證現行處理

- Email 去除首尾空白後，有輸入即可按「取得驗證碼」。按下才驗證格式，錯誤顯示「mail格式錯誤無法發送驗證碼」。實際修改內容即清除錯誤，單純聚焦保留。Verification 返回 Login 時保留原本輸入。
- 有效登入寫入以 3 秒為等待門檻。原操作仍有效且收到可靠成功回應時直接發布 Session。明確失敗解除操作鎖並顯示相應錯誤。
- 結果未知時維持全畫面 Loading 與導覽鎖，最多自動執行兩次各 2 秒的原 Attempt ID 唯讀查核。查無紀錄、查詢失敗或逾時維持 Unknown。當前操作的可靠成功可停止等待並接續正常登入。
- 兩次仍未知時，於同一阻斷畫面顯示「請完全關閉APP後重新啟動」。同一執行環境停止操作，保留原寫入可能的持久化結果與 OTP 保留狀態。晚回應不再發布 Session，終止流程不清理或重送。完整重啟依 Startup 讀取並驗證 Session；其他失效原因保留既有 attempt 清理及所有權檢查。
- Android／iOS 的 Modal、原生返回與鍵盤、Email OTP autofill、實際裝置上的完整重啟及 P29 正式上架條件仍待驗證。

## 後續正式驗證

Production Release Checklist 另包含社群品牌與平台審核、憑證安全儲存、Access Token／Refresh Token 自動更新、OTP 重發及舊碼失效、後端 Rate Limit 與跨 Provider 帳號關聯策略。正式 Build 必須停用可繞過驗證的 Mock Auth。

## Auth Code Review 修正

- Verify 從 Auth Context 讀取驗證中的 Email，網址只使用 /verification。返回 Login 清除驗證中的 Email，表單仍保留原輸入。登入、登出也會清除驗證資料。OTP Challenge 與重發限制維持在共用 Mock 服務。
- Challenge 的 used 與 saving 旗標共用同一筆記憶體資料。開始儲存 Session 時鎖定該筆驗證與重發，成功才標記已使用，失敗釋放鎖定供重試。已使用的 Challenge 無法再次驗證，原重發期限仍生效。重發建立新的可用 Challenge。固定 Mock 碼無法驗證正式 OTP 新舊碼失效。
- 登出在操作開始時立即鎖定並停用按鈕。儲存清除成功時由 Protected Routes 導向，清除失敗時 Session 保留並提示錯誤。

## Auth UI 第一輪驗收調整

- Login 的 Email 提示為 xxxxxx@mail.com。取得驗證碼按鈕由頁面橫列置中，沿用共用 Button 的尺寸。共用 Input 的 Focus 邊框與陰影見 [Input 規格](./INPUT_SPEC.md)。
- Verify 沿用單一原生 TextInput。聚焦時依原生游標位置只高亮一格底線，Blur 後還原。原生 autoFocus 處理進頁聚焦，重發成功清除輸入並聚焦首格。Web 使用底線提供焦點提示。
- keyboardType 為 number-pad。原生虛擬鍵盤是否自動彈出由平台決定，實機結果待驗證。

## UI-06｜Verify 文字重疊

Android Expo Go 實機回報，輸入驗證碼後，六格數字與原生 TextInput 的小字同時顯示。此次僅在原生輸入欄加入 opacity: 0，保留原有屬性與輸入機制。重疊原因尚未確認，修正效果待 Android 實機驗收。


## R07-2 Step 6 結果確認邊界

此節至 P30 保留 R07-2 歷史紀錄。現行 Login／Verification 依上方 P1-02 執行。

- Mock OTP 發送、重發和社群結果產生為同步操作；OTP 格式錯誤、過期、已使用與重複驗證保留既有拒絕規則。
- 社群登入與 OTP 驗證將 Attempt ID 與 Session 存在同一筆版本化記錄。只有原操作仍有效、唯讀查詢取得同鍵且身分一致的有效 Session，才發布登入狀態。舊格式仍可用於 Startup。
- 保存或結果查詢各自等待最多 5 秒。逾時、儲存拒絕及查無證據維持 Unknown；不重送。OTP 在可靠保存後消耗一次，保存未確認期間阻止重複驗證。
- P25-E：Web Confirm 回傳 false 或被抑制時，Login／Verification 各在 NavigationBar 下方固定區域顯示既有「重新確認結果」Button。品牌按鈕、OTP 及重發入口保留並鎖定；Button 只重新開啟 Confirm。
- Native 沿用 P25／P25-A 單鍵 Alert（Android 不可取消）及 Spinner。若提示期間已取得可靠且驗證有效的 Session 證據，使用者確認後直接採用。原寫入晚回的 ACK 只證明寫入曾完成，還須在按下後查核目前 Session；失效回呼不能續行。


### Step 6 第二輪審查

- 提示、查詢及發布前準備若拋出例外，仍屬 Unknown。Web 保留結果確認按鈕；Native 沿用 P30 頁內入口處理原生 Alert 呈現失敗。舊回呼須核對提示與操作所有權。

### P30｜Native Unknown 頁內確認入口

Login／Verification 進入 Unknown 時，在原 P25-E 位置顯示既有「重新確認結果」按鈕，並同時嘗試一次原生 Alert。兩入口競爭同一輪確認；按下後恢復 Spinner，仍未知才重開一輪。維持原 Attempt ID、操作鎖與 P25-A 的有效 Session 證據確認。頁面失效後撤銷確認及過期回呼。Web 保留原 P25-E 行為。

### P29｜Session 儲存恢復

2026/12/05 Product Owner 核准方案 C。F03 為 **Deferred**，Session 儲存恢復機制在正式 Supabase Auth 整合階段處理。此決策僅適用於 Mock Auth 開發。AsyncStorage 2.2.0 的寫入與刪除無取消介面，Mock Auth 持續依既有寫入順序、Unknown 操作鎖、獨立唯讀查詢、Attempt ID、操作所有權、失效回呼防護和 OTP reservation／單次消耗機制運作。送出前失效的 OTP 可解除 reservation。

以下兩項均已透過故障注入重現。正式整合須明確驗證恢復策略及持久化一致性；Supabase Auth 的使用本身不足以通過驗收。

- **F03-A｜永久等待**：已送出的底層寫入永久未返回時，結果查詢仍可獨立執行，但登出、補償清理、後續寫入與 OTP reservation 可能持續阻斷。正式整合須注入永久等待及舊寫入遲到，驗證操作能恢復且舊寫入無法覆蓋新 Session。
- **F03-B｜失效 Session 復原**：失效登入嘗試已持久化且補償清理失敗時，Startup 可能採用該筆 Session。正式整合須注入清理失敗及重新啟動，驗證 Session 有效性、撤銷狀態及持久化一致性，並確認 Startup 拒絕已失效的登入結果。

F03-A 與 F03-B 均須驗證通過，才能通過正式產品上架驗收。原生實機與跨 JS runtime 的驗證維持待辦。
