# assets 說明

| 檔案 | 說明 |
|---|---|
| `air.jpg` | 「空襲」指揮官畫面（Gemini 生成）。 |
| `air.mp4` | 空襲影片，由 Gemini 或 Muse 生成。 |
| `hammer.jpg` | 「雷神之槌」指揮官畫面（Gemini 生成）。 |
| `hammer.mp4` | 雷神之槌影片，由 Gemini 或 Muse 生成。 |
| `intercept.mp4` `dive.mp4` `nuke.mp4` `recon.mp4` `win.mp4` `fleet.mp4` `radar.mp4` `cannon.mp4` | 攔截、潛航、核彈、衛星偵測、慶祝、解鎖新船、解鎖雷達、敗者福利的影片（Gemini/Muse 生成，播放時標示字幕）。 |
| `bgm.js` | 預設背景音樂 `fighting.mp3`（Suno 創作）的 base64，所以雙擊開啟也有音樂。 |
| `open_music.mid`（或 `.mp3` `.ogg` `.wav`） | 選用：`bgm.js` 為空時才會讀這個檔（僅網站上有效）。 |

## 換成自己的素材
- **最簡單**：遊戲內按「自訂素材」，選檔案即可（只存在你的瀏覽器，不會上傳）。
- **要讓所有玩家都看到**：取代這裡的同名檔案。圖片建議 16:9 約 900px 寬；影片 640×360、約 20fps、H.264+AAC、< 1MB。
  ffmpeg 範例：`ffmpeg -i in.mp4 -vf scale=640:360,fps=20 -c:v libx264 -crf 31 -pix_fmt yuv420p -c:a aac -b:a 64k -ac 1 -movflags +faststart out.mp4`

## 版權提醒
只放**你自己創作、或有明確授權可公開散布**的圖片、影片與音樂。用 AI 工具生成或「重新編曲」並不會讓原作的版權消失；遊戲、動漫、電影的配樂與角色也不能直接用。不確定時，請不要放。
