#!/usr/bin/env bash
# 一鍵跑完整測試（從專案根目錄執行：bash tests/run_all.sh）
# 需要：node、playwright（npm i playwright）、python3。會自動開 8769／8767 兩個本機伺服器。
# 用法：bash tests/run_all.sh        全部
#       bash tests/run_all.sh fast   只跑不需瀏覽器的測試（幾秒）
cd "$(dirname "$0")/.." || exit 1
export NODE_PATH=${NODE_PATH:-$(npm root -g)}
node_tests="core_golden core_golden:--events events camp6 upgrades multi i18n_keys data_check intercept_rate"
browser_tests="pwa skill_bar event_ui camp5 camp6_ui upgrade_ui r74_ui single_file canvas_board multi_ui multi_fast golden:check smoke features radar_bonus seed pvp_rejoin pvp pvp2 pvp_muse pvp_sync"
fail=0
run() { # name [arg]
  local n=${1%%:*} a=""; [ "$1" != "$n" ] && a=${1#*:}
  local s=$(date +%s); out=$(timeout 280 node tests/$n.js $a 2>&1); rc=$?
  if [ $rc -eq 0 ]; then echo "PASS  $n  $(( $(date +%s)-s ))s"; else echo "FAIL  $n  (rc=$rc)"; echo "$out" | tail -5 | cut -c1-200; fail=1; fi
}
for t in $node_tests; do run $t; done
s0=$(date +%s); if out=$(python3 tools/check_assets.py 2>&1); then echo "PASS  check_assets  $(( $(date +%s)-s0 ))s"; else echo "FAIL  check_assets"; echo "$out" | grep FAIL | head -5; fail=1; fi
if [ "$1" != "fast" ]; then
  for port in 8769 8767; do (setsid nohup python3 -m http.server $port >/dev/null 2>&1 </dev/null &); done; sleep 1
  for t in $browser_tests; do run $t; done
fi
[ $fail -eq 0 ] && echo "ALL PASS" || echo "SOME FAILED"
exit $fail
