# 迷你海戰

網頁版海戰棋闖關遊戲（4 場戰役、逐步解鎖艦艇與地圖、必殺技、核彈結算、雙人連線）。

- 玩：直接用瀏覽器開 `index.html`（Chrome/Edge 最佳）。連線對戰需要網路。
- **Android 手機**：不要從「檔案管理員／下載」直接點 `index.html`（Chrome 會用 `content://` 開檔，讀不到同資料夾的 CSS 與 JS，畫面會是白底、沒有棋盤）。請改用**單檔版** `迷你海戰_單檔版.html`（所有檔案已內嵌，約 7 MB，可用 LINE／雲端／USB 傳到手機再開），或用網址開啟。單檔版用 `python3 tools/build_single.py` 建置（改過遊戲後要重新建置）。
- 想改：先看 [ARCHITECTURE.md](ARCHITECTURE.md)。
- 想換圖片、影片、音樂：遊戲內按「自訂素材」（只存在你的瀏覽器），或取代 `assets/` 裡同名檔案。
- 測試：見 ARCHITECTURE.md 的「測試」一節。


## 語言 / Languages
遊戲目前有繁體中文與 English，上方 🌐 按鈕可切換。文字都在 `locales/`，改字或新增語言的方法見 `locales/README.md`；`tools/locale-check.html`（雙擊開啟）可檢查語系檔。

## 加到主畫面（PWA）
放上 https 網址後可安裝成 App、全螢幕、離線可玩。步驟見 `PWA_上線與安裝說明.md`。改版後記得執行 `python3 tools/make_pwa.py`。
