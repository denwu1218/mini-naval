#!/usr/bin/env python3
"""把整個遊戲打包成「單一 HTML 檔」（CSS、JS、語系、圖片、影片、音樂、PeerJS 全部內嵌）。
用途：手機（尤其 Android 用檔案管理員／LINE／下載資料夾以 content:// 開檔）無法讀取同資料夾的其他檔案，
      只能開單一檔案。用法：  python3 tools/build_single.py  → 輸出 迷你海戰_單檔版.html（約 8 MB）
注意：這個單檔版是「建置結果」，要改遊戲請改原始檔再重新建置，不要直接改單檔版。"""
import re, base64, os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, '迷你海戰_單檔版.html')
rd = lambda p: open(os.path.join(root, p), encoding='utf-8').read()
def data_uri(p):
    ext = p.rsplit('.', 1)[1].lower()
    mime = {'jpg': 'image/jpeg', 'png': 'image/png', 'mp4': 'video/mp4', 'webm': 'video/webm', 'mp3': 'audio/mpeg'}[ext]
    return 'data:%s;base64,%s' % (mime, base64.b64encode(open(os.path.join(root, p), 'rb').read()).decode())
def js_safe(s): return s.replace('</script', '<\\/script').replace('<!--', '<\\!--')
html = rd('index.html')
html = re.sub(r'<link rel="(?:manifest|apple-touch-icon|icon)"[^>]*>\n', '', html)   # 單檔版不是 PWA
html = html.replace('<link rel="stylesheet" href="css/style.css">', '<style>\n' + rd('css/style.css') + '\n</style>')
def inline(m):
    src = m.group(1)
    code = rd(src)
    if src == 'js/assets.js':   # 預設素材路徑換成內嵌的 data URI；BGM 與 PeerJS 在下面先內嵌
        def rep(mm): return "'%s'" % data_uri(mm.group(1))
        code = re.sub(r"'(assets/[A-Za-z0-9_.-]+\.(?:jpg|png|mp4|webm))'", rep, code, count=0)
    return '<script>\n' + js_safe(code) + '\n</script>'
# BGM（window.BGM_B64）與 PeerJS 必須在 assets.js／pvp.js 之前就存在
pre = '<script>\n' + js_safe(rd('assets/bgm.js')) + '\n</script>\n<script>\n' + js_safe(rd('assets/peerjs.min.js')) + '\n</script>\n'
html = html.replace('<script src="js/nv.js"></script>', pre + '<script src="js/nv.js"></script>', 1)
html = re.sub(r'<script src="([^"]+)"></script>', inline, html)
assert 'src="js/' not in html and 'href="css/' not in html, '還有外部檔案沒內嵌'
open(out, 'w', encoding='utf-8').write(html)
print('OK', out, '%.1f MB' % (os.path.getsize(out) / 1e6))
