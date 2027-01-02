#!/usr/bin/env python3
"""素材檢查（R6）：命名、格式、大小、與程式登記是否一致，以及公開包有沒有夾帶私人素材。
用法：
  python3 tools/check_assets.py               檢查這個專案的 assets/
  python3 tools/check_assets.py --package X   檢查公開包（資料夾或 .zip）：不得含私人素材／MIDI／原檔壓縮包
規則全文見「素材規則.md」。有 FAIL 就離開代碼 1。"""
import os, re, sys, json, subprocess, zipfile
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
fails, warns = [], []
def fail(m): fails.append(m); print('FAIL', m)
def warn(m): warns.append(m); print('warn', m)
def okp(m): print('ok  ', m)
NAME = re.compile(r'^[a-z0-9][a-z0-9_.-]*\.(jpg|png|mp4|webm|js)$|^README\.md$')
LIM = {'jpg': 300_000, 'png': 300_000, 'mp4': 1_500_000, 'webm': 1_500_000, 'js': 4_000_000}
FORBID = [re.compile(p, re.I) for p in (r'\.midi?$', r'PRIVATE', r'(^|/)assets-private/', r'原檔', r'(^|/)backup/')]
EXTRA_OK = {'peerjs.min.js', 'bgm.js', 'README.md'}   # 不是 ASSET_DEFAULT 的素材，但本來就該在 assets/

def probe(p):
    try:
        o = subprocess.check_output(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', p], stderr=subprocess.DEVNULL)
        return json.loads(o)
    except Exception: return None

def check_project():
    ad = os.path.join(root, 'assets')
    src = open(os.path.join(root, 'js', 'assets.js'), encoding='utf-8').read()
    reg = set(re.findall(r"'assets/([A-Za-z0-9_.-]+)'", src.split('const ASSET_INFO')[0]))
    files = sorted(f for f in os.listdir(ad) if os.path.isfile(os.path.join(ad, f)))
    total = 0
    for f in files:
        p = os.path.join(ad, f); sz = os.path.getsize(p); total += sz
        if not NAME.match(f): fail('檔名不合規則（小寫英數、_ - .，副檔名 jpg/png/mp4/webm/js）：' + f); continue
        if f not in reg and f not in EXTRA_OK: fail('assets/ 有檔案沒在 js/assets.js 登記：' + f)
        ext = f.rsplit('.', 1)[1]
        if ext in LIM and sz > LIM[ext]: fail('%s 太大 %.2f MB（上限 %.1f MB）' % (f, sz / 1e6, LIM[ext] / 1e6))
        if ext == 'mp4' or ext == 'webm':
            info = probe(p)
            if not info: warn('ffprobe 讀不到 ' + f); continue
            v = [s for s in info['streams'] if s['codec_type'] == 'video']; a = [s for s in info['streams'] if s['codec_type'] == 'audio']
            if not v: fail(f + ' 沒有影像'); continue
            if ext == 'mp4' and v[0]['codec_name'] != 'h264': fail('%s 影像編碼是 %s，請用 h264（手機才播得動）' % (f, v[0]['codec_name']))
            if int(v[0]['width']) > 1280: fail('%s 寬度 %s 超過 1280' % (f, v[0]['width']))
            if not a: warn(f + ' 沒有聲音軌')
            elif ext == 'mp4' and a[0]['codec_name'] != 'aac': fail('%s 聲音編碼是 %s，請用 aac' % (f, a[0]['codec_name']))
            if float(info['format'].get('duration', 0)) > 30: fail(f + ' 超過 30 秒')
    for r in sorted(reg):
        if r not in files: fail('js/assets.js 登記了但檔案不存在：assets/' + r)
    if total > 8_000_000: fail('assets/ 總大小 %.1f MB 超過 8 MB' % (total / 1e6))
    okp('assets/ 共 %d 檔、%.1f MB，登記 %d 項' % (len(files), total / 1e6, len(reg)))

def check_package(x):
    if x.endswith('.zip'): names = zipfile.ZipFile(x).namelist()
    else: names = [os.path.relpath(os.path.join(d, f), x).replace(os.sep, '/') for d, _, fs in os.walk(x) for f in fs]
    bad = [n for n in names if any(r.search(n) for r in FORBID)]
    for n in bad: fail('公開包不得包含：' + n)
    okp('公開包 %d 個檔案，已檢查私人素材關鍵字' % len(names))

if len(sys.argv) > 2 and sys.argv[1] == '--package': check_package(sys.argv[2])
else: check_project()
print('FAIL check_assets（%d 項）' % len(fails) if fails else 'OK check_assets（警告 %d 項）' % len(warns))
sys.exit(1 if fails else 0)
