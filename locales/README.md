# 語系檔（給老師與同學）

遊戲裡所有看得到的文字都放在這個資料夾，**不用改程式**就能翻譯或改字。

## 改字 / 翻譯
1. 打開 `zh-TW.js`（繁體中文，標準版）或 `en.js`（英文）。
2. 每行是 `'鍵': '文字'`。只改右邊的文字，**不要改左邊的鍵**。
3. 文字裡的 `{p0}`、`{p1}` 是程式填進去的數字或名稱（例如回合數），**要保留**，順序可以調整。
4. 存檔後重新整理遊戲即可。

## 新增一種語言（例如日文）
1. 複製 `en.js` 改名 `ja.js`，把第一行 `NV.register('en', 'English', {` 改成 `NV.register('ja', '日本語', {`，翻譯右邊的文字。
2. 在 `index.html` 的 `<script src="locales/en.js"></script>` 下面加一行 `<script src="locales/ja.js"></script>`。
3. 在 `tools/locale-check.html` 的「新增的語言檔加在這裡」加同樣一行。
4. 雙擊 `tools/locale-check.html`：它會告訴你缺哪些句子、哪裡的 `{p0}` 寫錯。
5. 遊戲上方會出現 🌐 按鈕可切換語言（選擇會記在瀏覽器；網址加 `?lang=ja` 也可以直接指定）。

缺的句子會自動顯示繁體中文，不會當機。鍵的前綴代表出現位置：`html`＝index.html、`game`＝js/game.js、`pvp`＝連線對戰……

## 給工程師
- 程式取字：`NV.t('game.012')`、`NV.t('pvp.002', { p0: 局數 })`；HTML 用 `data-i18n` / `data-i18n-html` / `data-i18n-attr-aria-label`。
- 必須是「一般 script」：雙擊 `index.html`（file://）時 ES 模組與 fetch 讀 JSON 都會被瀏覽器擋，已實測。
- 自動檢查：`node tests/i18n_keys.js`（程式用到的鍵都存在、各語言鍵與 `{pN}` 一致、程式裡沒有寫死的中文）。
- 已知限制：部分句子是「含 HTML 的整段範本」（對話框），翻譯時請保留標籤。之後會逐步拆成更小的句子。
