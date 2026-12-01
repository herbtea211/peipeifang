# 配配方 App 架構參考

本文件記錄目前的路由、Layout 職責與導覽規則。開發階段與進度由 [DEV_PLAN.md](./DEV_PLAN.md) 維護。

## 開發原則

優先讓產品規格適應原生能力，而非為非必要的互動差異增加技術複雜度。此原則適用於整個專案及所有開發階段。產品規格與原生能力有衝突時，先評估調整規格的可行性，經 Product Owner 確認後再執行。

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
- Detail 依登入 User ID 與路由 Recipe ID 讀取，不依賴 Index 傳入資料。只在 Navigation Focus 重新讀取，並以請求代次和輸入版本保護畫面。Navigation Blur 或確定被 Stack 移除時，只在目前數量有效且改變時非阻塞寫入 latestQuantity。Input Blur 不寫入。
- Detail 重新讀取確認配方已刪除時返回 Index 並通知。首次進入不存在、已刪除或無權存取的 ID，返回並重讀 Index，移除無效路由，透過 Tabs 統一通知「無法開啟此配方」。資料讀取失敗仍走既有錯誤流程。
- 正常由 Detail 進 Edit 時，以 Recipes Stack 範圍的單次記憶體交接取得原始配方。Edit 建立獨立 Draft，URL 只傳 ID。直達或重整則以目前的 User ID 重讀完整配方；P05 已定案。未取得有效原始配方時，無效 Edit URL 沿用 P04，移除路由、返回並重讀 Index，再顯示中性通知。讀取失敗仍用 noAdd 重讀。
- Add 與 Edit 共用 RecipeForm、材料 Sheet、Dirty Guard、儲存鎖定及 5 秒 API 預算。Edit 成功回原 Detail，另存成功移除舊 Detail 與 Edit。原生重設 Recipes Stack 為 Index 與新 Detail；Web 先返回 Index 註冊歷史，再推入新 Detail。
- Index 沿用 ListItem 左滑與刪除確認，持久化成功才更新清單和 Empty State。成功寫入使舊清單讀取失效，Index 取得焦點時仍重讀。P07 復原成功後，各平台直接更新 Index，配方依原排序顯示，無額外成功通知。
- P06：依 Session User ID 掛載一個 Android Expo UI SnackbarHost。R02／R04 背景訊息與 R06 復原／重試一起進入原生佇列，採 Long 及原生動作，無優先權。已安裝的 Expo UI 58.0.28 沒有公開的 dismiss、replace 或清空佇列 API，Host 卸載會取消原生 coroutine。
- iOS 沿用原生 Alert，Web 沿用瀏覽器 dialog，由訊息說明確認所對應的操作。動作只消耗一次，綁定 Session 和刪除週期。切換帳號時舊通知回呼失效，已送出的寫入仍只作用於原帳號。

## 未來規劃

- 配方、採購的詳情等瀏覽頁面原則上保留 Bottom Tab。
- 驗證畫面目前以導覽測試為主。正式登入、驗證、配方 CRUD 和採購流程依開發計畫實作。
- 正式頁面完成時可移除臨時測試文字、按鈕及畫面框架。

## 維護方式

新增、移除或調整頁面、Layout 或導覽規則時，同步更新本文件的路由圖、職責與檔案對照。功能驗證後才從「未來規劃」移到已實作說明。
