# 迷你海戰 — 架構說明（給接手的人與 AI）

一款 6×6～10×10 的海戰棋闖關遊戲，共 4 場戰役，可與電腦或朋友（PeerJS）對戰；規則核心另外支援多方／組隊模式（目前只有試玩頁）。
**純靜態網頁，沒有建置步驟**：直接開 `index.html` 就能玩（file:// 也行；全部是傳統 script，不用 ES module、不用 fetch）。

## 三層結構（R3 之後）

```
資料層   data/*.js            艦艇、必殺技、戰役、規則數字（NV.data.*）——同學改這裡就能改關卡
規則核心 js/core/*.js         純規則、不碰畫面、Node 也能跑（NV.core.*）——所有「誰打中誰」的判定都在這裡
畫面層   js/*.js、css、assets  拿核心回傳的「事件」播動畫、寫戰報、切換階段
```
**鐵則：規則只寫在核心；畫面層不改盤面、不擲骰。** 這樣單人、連線、多方、Node 測試都共用同一份規則。

## 檔案分工

```
index.html          頁面骨架與 script 載入順序
css/style.css       全部樣式
data/               ships.js skills.js campaigns.js rules.js（資料）、validate.js（資料檢查）、README.md
locales/            zh-TW.js（標準）、en.js；README.md 說明怎麼加語言
js/nv.js            NV 命名空間、語系 NV.t()
js/config.js        把 data 組成 SHIPS/CAMPS/UNLOCKS/SKILLS、種子解析（parseSeed）、全域 S 的宣告、later()
js/core/rng.js      種子亂數（狀態公開：a、count）、hashSeed
js/core/rules.js    部署、命中 fire（含耐久 2）、攔截、潛航、雷達、AI、bonusLine（純函式，第一個參數是 G）
js/core/game.js     單場流程：newGame / startBattle / resolveAttack / enemyPlan / settle / bonus / hash / serialize
js/core/multi.js    多方模式：隊伍交錯、淘汰、一次性核彈、最後一擊、敗者福利
js/engine.js        畫面用的薄包裝（把目前的 S 傳給 core/rules.js）
js/audio.js assets.js music.js   音效、素材（IndexedDB）、MIDI 音樂
js/fx.js            攻擊動畫、必殺技過場、影片（playVideo）、核彈（nukeScene）
js/game.js          畫面流程：newGame、startTurn、chooseSkill、resolveAttack（呼叫核心→播事件）、settle、finish
js/render.js dialogs.js ui-settings.js ships-art.js   繪製、對話框、工具列、艦艇 SVG
js/pvp.js           連線對戰（PeerJS）
js/board-canvas.js  R5 畫布棋盤：格子／艦艇／標記／火焰畫在 <canvas class="bcv">，爆炸、水柱、環波、火花畫在 <canvas class="fxc">（設定「繪圖：畫布／經典」，A.cv）
js/multiui.js       多方對戰畫面（模式選單、縮圖、核彈/必殺技選單、事件播放 mPlay、結算）；規則在 core/multi.js
js/mobile.js        手機橫式（compact）：選單抽屜、全螢幕、直放提示
js/main.js          啟動、熱重載、測試掛鉤（?test=1 時 window.__t）
tools/              data-check.html、locale-check.html、multi-lab.html（都可雙擊開啟或用本機伺服器）
tests/              見「測試」
```
載入順序（重要）：`nv → locales → data → config → core/rng → core/rules → core/game → audio … engine → fx → game → render → dialogs → pvp → main`。頂層程式只能用已載入檔案的東西；函式內部執行時才呼叫的不限。新增檔案要在 index.html 加一行，並避免全域名稱撞名。

## 狀態：S 就是核心的 G
`S = NV.core.game.newGame(...)` 的回傳物件，畫面層只多加 `log`、`animOwner`、`pendSonar`、`pendSettle` 等顯示欄位。
```
S = { camp(戰役編號), cfg(戰役資料), n, turn, phase, mode, dir, seed, layoutN, sonar, radarUsed, result,
      sides:[side0, side1], me(本機是第幾個), first(每回合誰先出手), actor(現在輪到誰), pvp?, rng }
S.player / S.enemy  只是 sides[me] / sides[1-me] 的別名（同一個物件）
side = { ships:[{key,name,size,h,cells,hits,sunk,dived}], map:N×N, shield, radar, ghost }
map：0 未攻擊／1 落空／2 命中／3 受損（只在耐久 2 的新模式出現）
phase（畫面）：setup → menu / player → anim → enemy → between → … → settle → over
```

## 事件驅動：核心先算完，畫面再播
`CG.resolveAttack(G, who, spec)` 一次算完並回傳事件：`attack`（含攔截、結果）、`dive`、`hunterSelf`、`actDone`、`turn`／`sonar`、`settle`、`over`…
畫面層的 `resolveAttack()`（js/game.js）流程：先用 `anim` 階段重畫（顯示舊盤面）→ 呼叫核心（此時盤面已更新）→ 照事件播動畫、寫戰報 → 依 `S.actor` 決定下一步。
所以「核心已經改了盤面、畫面還在播舊動畫」是正常的；動畫期間不要呼叫 `render()`。
`takeTurnEvents()` 把核心提早算好的聲納提示暫存，等回合真的切換才顯示。

## 規則重點（細節見 迷你海戰_規則說明書）
- 戰役：`NV.data.campaigns[i] = {n, turns, skills[], fleet[], radar?}`。每回合 first 先、另一方後，第二個行動完成才進下一回合。
- 亂數順序（會影響種子重播與連線同步，**不要隨便改**）：部署 → 開戰時 `hashSeed(seed,7777)` 重設 → 每次攻擊依序：攔截判定、潛航種子 ds、自爆偏移（+神風目標）。`tests/golden.js` 與 `tests/core_golden.js` 靠它擋住誤改。
- 攔截率、雷達、連線與多方常數都在 `data/rules.js`。
- 結算（經典 1v1）：只有一方核潛存活 → 該方勝；雙方核潛都沉 → 比存活艦艇數；都活 → 平手；勝負由 `CG.settle`。
- 多方模式（`NV.core.multi`）：N 方、可分隊、每格耐久 2、無回合上限、全隊艦艇沉光淘汰、隊伍交錯出手；每方第 5、10… 次行動可用必殺技／攔截網；自己第 25 次行動起可用一次性核彈（5×5、不可攔截）；盟友淘汰時每位存活盟友立刻「最後一擊」；連戰時敗方開局有敗者福利；行動數超過 `actionCap` 比存活艦艇。

## 連線對戰（pvp.js）
PeerJS 點對點，**指令同步**：兩端用同一個核心與房主的亂數種子各自算出相同結果，只傳「操作指令」。
- 訊息：`ready{fleet, seed}`（交換艦隊與房主種子）→ `atk{turn,mode,dir,r,c,h}` / `shield` / `rematch` / `bye`；另有 `sync`／`syncreq`（重新同步）。可靠傳輸層（seq/ack/每 1.5 秒重送、去重、watchdog）來自 Muse。
- 雙方狀態固定照 host、guest 順序放進 `S.sides`；`S.me` 是本機位置，`S.first` 是先攻方。
- `atk.h` 是攻擊前的盤面指紋 `CG.hash(S)`（含亂數位置）。對不上 → 不執行該次攻擊，以房主盤面為準重新同步（`pvpDesync`／`pvpAdopt`，自動）。
- 三戰兩勝：`S.pvp.match = {wins, game, first, over, bonus}`；敗方下一局先攻並有敗者福利（`CG.bonus`，位置由艦隊配置＋局數決定，兩端各自算出相同結果）。
- 限制：雙方都知道對方艦隊位置（不防作弊）。claude.ai 內嵌頁面禁止 WebRTC，連線只能在下載後用 Chrome/Edge 開。

## 資料、語系、種子
- 改關卡：只改 `data/*.js`，用 `tools/data-check.html` 檢查；文字在 `locales/`，用 `tools/locale-check.html` 檢查。
- 種子：`?seed=123456`（或 `123456-2` 表示第 2 次配置），只用於載入後第一局。敵艦配置＝f(seed)；我方第 k 次配置＝f(seed,k)。畫面特效用 `Math.random`，所以開關動畫不會改變戰局。

## 影片與音樂
預設影片在 assets/（640×360、20fps）：air、hammer、intercept、dive、cannon、recon、nuke（發射＋水面爆炸合併）等。`playVideo(src,{caps,max})` 播放時背景音樂降到 0.03（`duckMusic`）；影片關閉時改用大字顯示相同字幕。

## 測試（Node + Playwright；先 `npm i playwright`，再 `python3 -m http.server 8769`/`8767` 另開）
| 指令 | 內容 |
|---|---|
| `node tests/core_golden.js` | **不需瀏覽器**：核心打 40 場黃金對局，逐回合雜湊要與 `tests/golden/v22.json` 相同 |
| `node tests/multi.js` | **不需瀏覽器**：多方模式 46 項（耐久、順序、淘汰、核彈、最後一擊、電腦對打 48 局） |
| `bash tests/run_all.sh`（`fast` 只跑不需瀏覽器的） | 一鍵跑完整測試，列出每項 PASS/FAIL 與秒數（約 8 分鐘；最慢的是 `seed` 約 3.5 分） |
| `node tests/intercept_rate.js` | 普通攻擊攔截率（單機電腦 1/16，其餘 1/12）：核心跑 20 萬次實測 |
| `node tests/pwa.js` | PWA：註冊 sw.js、全部檔案進快取、離線重新整理可玩、影片 Range 206、改版後清舊快取並提示（含 `tools/make_pwa.py` 產生的 sw.js） |
| `node tests/single_file.js` | 單檔版（`tools/build_single.py`）：單獨放在空資料夾以 file:// 開啟，要有樣式、畫布、素材、無錯誤（模擬 Android 的 content://） |
| `node tests/multi_fast.js` | 多方快轉：我的隊伍全滅後自動快轉並出現結算；有快轉按鈕 |
| `node tests/canvas_board.js` | 畫布棋盤：艦艇／命中標記有畫出來、特效粒子會清空、切「經典」回到 DOM 版再切回來 |
| `node tests/multi_ui.js free3 45` | 多方畫面：隨機操作 45 次行動（可改模式 duo/free3/twoone/free4、行動數），不可出現錯誤 |
| `node tests/golden.js check` | 瀏覽器版黃金測試（畫面層＋核心，40 局） |
| `node tests/smoke.js` `features.js` `radar_bonus.js` `seed.js` | 單人功能、技能、雷達、敗者福利、種子 |
| `node tests/pvp_rejoin.js` | 對手重新整理後用同一代碼重新加入（房主舊連線還開著）：雙方要重置成新的一場並能開打 |
| `node tests/pvp.js` `pvp2.js` `pvp_muse.js` `pvp_sync.js` | 連線（假 Peer）：完整局、丟包重送、指令同步與故意弄壞後自動重新同步 |
| `node tests/data_check.js` `i18n_keys.js` `i18n_equiv.js` | 資料檢查、語系鍵一致、畫面文字等價 |
測試網址需加 `?test=1`（暴露 `window.__t`）。瀏覽器測試彼此會搶資源，建議逐個跑；伺服器在不同 shell 呼叫之間可能被收掉，要重開。

## R4 手機與多方畫面
- 手機橫式：`@media (orientation:landscape) and (max-height:540px)`＝ compact；`html.compact` 由 mobile.js 切換。觸控點擊「第一次預覽、第二次確認」。
- 多方畫面：`startMulti(key)` 建立 `core/multi` 的 G 並當作 S；`S.player`＝我方、`S.enemy`＝目前選的目標（點縮圖切換）。`mAttack` 送指令 → `MU.act` → `mPlay(事件)` 逐一播動畫；`mStatus` 畫狀態列；結算用自己的對話框，不影響戰役解鎖。
- 受損格（map 值 3）畫成橘色 `.cell.dmg`。

## R5 畫布棋盤
- 格子仍是透明 `<button>`（點擊、鍵盤、讀屏、觸控都不變）；`paintBoard` 照舊設定每格的 class，`board-canvas.js` 讀這些 class 畫出畫面，艦艇由 `shipSVG` 轉成圖片後依格子大小快取。內容沒變就不重畫。
- 動畫迴圈只在有火焰／沉沒動畫／粒子時跑（約 30fps，頁面隱藏時暫停）；**省電模式或「減少動畫」時不跑迴圈、不放粒子**，標記靜態畫出。
- 飛機、飛彈等飛行動畫（`animateAttack` 的 DOM 元素）這一版仍是原本的 CSS 做法。經典版（DOM/CSS）保留，設定可切換。
- golden 基準（v22）是用舊的普通攔截率 1/12 錄的，所以 golden 測試會把 `intercept.normal` 暫時設回 1/12；正式規則的機率由 `intercept_rate.js` 負責。
- 測試注意：golden 測試用 Playwright 假時鐘，粒子迴圈在假時鐘下會明顯變慢，所以該測試開省電模式（`mnb-lite=1`）。

## 路線（R3 完成後）
R4 手機介面 → R5 Canvas/Pixi 棋盤 → R6 素材流程 → R7 技能冷卻／事件／升級 → R8 多人連線（多方）→ R9 編輯器。多方模式的畫面、核彈／最後一擊影片、連戰流程都在 R4 之後接。


## PWA（R5.5）
- `manifest.webmanifest`、`icons/`、`sw.js`（由 `tools/make_pwa.py` + `tools/sw.template.js` 產生；**改了任何遊戲檔案後都要重跑 `python3 tools/make_pwa.py`**，版本號 = 檔案內容雜湊）、`js/pwa.js`（註冊與安裝按鈕）。
- 只在 http(s) 有效；file://、content://、單檔版自動略過。自動測試（webdriver）預設不註冊，需 `localStorage['mnb-sw']='1'`。
- sw 策略：安裝時預先快取全部檔案（約 6 MB）、之後一律快取優先；影片自行回 206。外部請求（PeerJS 雲端）不攔。
- 上到 Claude 作品頁時**不要**放 sw.js／manifest／icons（作品頁常更新，快取會讓人看到舊版）。
- 單機攔截率：`intercept.normalAI`（電腦 1/16），其餘普通攻擊 `intercept.normal`（1/12）。
