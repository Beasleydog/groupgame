#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Where to deploy. Not in git.
[[ ! -f .env.deploy ]] || source .env.deploy
: "${GROUPGAME_TARGET:?Set it in .env.deploy, for example ubuntu@203.0.113.10}" "${GROUPGAME_SSH_KEY:?Set it in .env.deploy}"
npm run typecheck
npm test
npm run build

target=$GROUPGAME_TARGET
key=$GROUPGAME_SSH_KEY
opts=(-i "$key" -o BatchMode=yes -o StrictHostKeyChecking=yes)
archive=$(mktemp)
trap 'rm -f -- "$archive"' EXIT
tar -czf "$archive" dist
remote=$(ssh "${opts[@]}" "$target" 'mktemp /tmp/groupgame.XXXXXXXXXXXX')
[[ $remote =~ ^/tmp/groupgame\.[a-zA-Z0-9]+$ ]]
scp "${opts[@]}" "$archive" "$target:$remote"
ssh "${opts[@]}" "$target" "bash -s -- $remote" <<'REMOTE'
set -euo pipefail
archive=$1
base=/home/ubuntu/groupgame
node=/home/ubuntu/.nvm/versions/node/v22.20.0/bin/node
pid=
cleanup() {
  if [[ -n $pid ]]; then kill "$pid" 2>/dev/null || true; fi
  rm -f -- "$archive"
}
trap cleanup EXIT
mkdir -p "$base/releases"
cd "$base"
exec 9>.deploy.lock
flock -n 9
stamp=$(date -u +%Y%m%d%H%M%S%N)
release=$base/releases/$stamp
mkdir "$release"
tar -xzf "$archive" -C "$release"
port=$("$node" -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
HOST=127.0.0.1 PORT=$port "$node" "$release/dist/server.mjs" &
pid=$!
healthy() {
  for _ in {1..30}; do
    if curl -fs --max-time 1 "http://127.0.0.1:$1/health" | grep -q '"ok":true'; then return 0; fi
    sleep .3
  done
  return 1
}
healthy "$port"
kill "$pid"
wait "$pid"
pid=
previous=$(readlink -f current || true)
[[ -L current ]] || previous=
switch_to() {
  ln -s "$1" ".current-$stamp"
  mv -Tf ".current-$stamp" current
}
switch_to "$release"
if ! sudo -n systemctl restart groupgame.service || ! healthy 3230; then
  echo "Health check or restart failed, rolling back" >&2
  if [[ -n $previous ]]; then
    switch_to "$previous"
    sudo -n systemctl restart groupgame.service
    healthy 3230
  else
    unlink current
    sudo -n systemctl stop groupgame.service
  fi
  exit 1
fi
find releases -mindepth 1 -maxdepth 1 -type d -printf '%f\n' |
  grep -E '^[0-9]{23}$' | sort -r | tail -n +6 |
  while read -r old; do
    if [[ $old != "$stamp" ]]; then rm -rf -- "releases/$old"; fi
  done
REMOTE
