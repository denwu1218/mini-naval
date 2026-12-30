#!/usr/bin/env python3
"""產生 sw.js（Service Worker）：把遊戲所有檔案列進預先快取清單，並用內容雜湊當版本號。
每次改了遊戲檔案後都要重跑：  python3 tools/make_pwa.py
版本號變了，手機下次連網開啟時就會自動下載新版。"""
import os, hashlib, json
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP_DIR = {'tests', 'tools', 'backup', '.git', 'node_modules'}
SKIP_FILE = {'sw.js', 'diagnose.html'}
files = []
for d, ds, fs in os.walk(root):
    ds[:] = sorted(x for x in ds if x not in SKIP_DIR and not x.startswith('.'))
    for f in sorted(fs):
        rel = os.path.relpath(os.path.join(d, f), root).replace(os.sep, '/')
        if rel in SKIP_FILE or f.startswith('.') or f.endswith(('.md', '.zip', '.py')) or '單檔版' in f: continue  # dotfile（如 .gitignore）GitHub Pages 不提供，進快取清單會讓 SW 安裝失敗
        files.append(rel)
h = hashlib.sha256()
for f in files:
    h.update(f.encode()); h.update(open(os.path.join(root, f), 'rb').read())
ver = h.hexdigest()[:12]
tpl = open(os.path.join(root, 'tools', 'sw.template.js'), encoding='utf-8').read()
out = tpl.replace('__VERSION__', ver).replace('__FILES__', json.dumps(['./'] + files, ensure_ascii=False, indent=1))
open(os.path.join(root, 'sw.js'), 'w', encoding='utf-8').write(out)
print('OK sw.js 版本', ver, '檔案數', len(files))
