# 迷你海戰 PWA：上線與安裝說明

PWA 讓學生用手機「加到主畫面」，之後像 App 一樣全螢幕開啟、沒有網址列，第一次連網載入後**離線也能玩**（連線對戰仍需要網路）。
前提：遊戲必須放在一個 **https 網址**。單檔版（.html）和直接點檔案開啟都不能做 PWA。

## 一、放上 GitHub Pages（免費 https）
1. 註冊／登入 GitHub，新增一個 repository（例如 `mini-naval`），設為 Public。
2. 解壓縮公開包 `mini-naval-public.zip`，把裡面的檔案（index.html、sw.js、manifest.webmanifest、assets、css、js…）用網頁的 **Add file → Upload files** 拖進去，Commit。
   - 不要放私人原檔（例如銀英傳 MIDI、`mini-naval-PRIVATE-originals.zip`）。
   - 請不要把 GitHub 密碼或 token 交給任何 AI 或網站。
3. Settings → Pages → Source 選 **Deploy from a branch**，Branch 選 `main`、資料夾 `/ (root)`，Save。
4. repo 根目錄請放一個空白的 `.nojekyll` 檔（公開包已附）。約 1～2 分鐘後會得到網址 `https://你的帳號.github.io/mini-naval/`。

## 二、學生安裝（Android Chrome）
1. **請用 Chrome**（三星預設瀏覽器不會出現安裝提示）開上面的網址，等畫面出現後多待約 10～20 秒（第一次會把約 6 MB 的檔案存起來）。
2. 選單裡若出現「📲 安裝成 App」就按它；或 Chrome 右上角 ⋮ → **安裝應用程式／加到主畫面**。
3. 主畫面會出現「迷你海戰」圖示，之後從圖示開啟就是全螢幕。

## 三、之後改版怎麼更新
1. 改完遊戲檔案後執行 `python3 tools/make_pwa.py`（重新產生 `sw.js`，版本號會變）。
2. 把有變動的檔案（一定包含 `sw.js`）重新上傳到 GitHub。
3. 學生下次連網開啟遊戲時會自動下載新版，並提示「重新開啟遊戲就會更新」。
   - 如果沒重跑 make_pwa.py，學生手機會一直用舊版。

## 四、已知限制與驗證狀態
- 2026-12-30 已在真機（手機 Chrome）驗證：出現「安裝 app」、安裝成功、飛航模式可玩。
- 上線時發現：預快取清單若含 `.gitignore` 等 dotfile，GitHub Pages 會回 404，Service Worker 安裝失敗、不出現安裝提示。`tools/make_pwa.py` 已改成跳過 dotfile 與點開頭資料夾（Muse 發現並修正）。
- 需要 Chrome 等支援 PWA 的瀏覽器；iPhone 要用 Safari 的「分享 → 加入主畫面」，我沒有測試。
- 方向預設鎖橫向（`manifest.webmanifest` 的 `orientation`），要允許直向就改成 `"any"`。
- 要做成真正的 APK 是下一步（Capacitor／GitHub Actions），確認 PWA 滿意後再決定。
