#!/bin/sh
# Every room and every level at every size, many at a time; prints only what went wrong. LANES=6 for a small computer.
cd "$(dirname "$0")/../.."
out=$(mktemp -d)
npx tsx tests/game/lab.ts > "$out/lab" 2>&1 &
ids=$(grep -ho "id: '[a-z-]*'" src/game/levels/*.ts | cut -d"'" -f2 | grep -v lobby)
for n in 7 6 5 4 3 2; do for id in $ids; do echo "$id $n"; done; done |
  xargs -P "${LANES:-12}" -L 1 sh -c 'npx tsx tests/game/report.ts "$1" "$2" > "$0/level-$2-$1" 2>&1' "$out"
wait
echo "ROOMS"; grep -A2 -E "STUCK|CRASH|RESET" "$out/lab" | cut -c1-330
echo "LEVELS ($(ls "$out"/level-* | wc -l) runs, $(grep -lE ':ok' "$out"/level-* | wc -l) finished)"
grep -h -A2 -E "STUCK|CRASH|RESET|Error|[3-9]x|[12][0-9]x|1[5-9][0-9]s|2[0-9][0-9]s" "$out"/level-* | cut -c1-420
rm -r "$out"
