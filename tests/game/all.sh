#!/bin/sh
# Every room and every level at every size, side by side; prints only what went wrong.
cd "$(dirname "$0")/../.."
out=$(mktemp -d)
npx tsx tests/game/lab.ts > "$out/lab" 2>&1 &
for n in 7 6 "5 2" "4 3"; do
  # shellcheck disable=SC2086
  (for k in $n; do npx tsx tests/game/report.ts "" "$k"; done > "$out/levels-$(echo $n | tr ' ' '-')" 2>&1) &
done
wait
echo "ROOMS"; grep -A2 -E "STUCK|CRASH|RESET" "$out/lab" | cut -c1-330
echo "LEVELS"; grep -h -A2 -E "STUCK|CRASH|RESET|[3-9]x|[12][0-9]x|1[5-9][0-9]s|2[0-9][0-9]s" "$out"/levels-* | cut -c1-420
rm -r "$out"
