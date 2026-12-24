#!/usr/bin/env bash
# Puts the online connector on the server it runs on.
#   TEQLI_HOST=deploy@address ./deploy.sh [status | logs | restart | rollback]
# TEQLI_HOST and TEQLI_KNOWN_HOSTS (a file with that computer's key) can be kept in deploy/local.env, which git ignores.
# What ships is the last commit, never the working folder.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(cd "$HERE/../../.." && pwd)"; REMOTE=/opt/teqli-mcp; SITE=https://mcp.teqli.teqpace.com
[[ -d /opt/homebrew/opt/rustup/bin ]] && PATH="/opt/homebrew/opt/rustup/bin:$PATH"
[[ -f "$HERE/local.env" ]] && source "$HERE/local.env"
: "${TEQLI_HOST:?set TEQLI_HOST, or put it in mcp/online/deploy/local.env}"
OPTS=(-o StrictHostKeyChecking=yes -o ConnectTimeout=15 -o BatchMode=yes)
[[ -n "${TEQLI_KNOWN_HOSTS:-}" ]] && OPTS+=(-o "UserKnownHostsFile=$TEQLI_KNOWN_HOSTS")
on() { ssh "${OPTS[@]}" "$TEQLI_HOST" "$@"; }
to() { scp -q "${OPTS[@]}" "$@"; }
healthy() { on 'for i in $(seq 40); do [ "$(docker inspect -f "{{.State.Health.Status}}" teqli-mcp 2>/dev/null)" = healthy ] && exit 0; sleep 2; done; exit 1'; }
back() { on "cd $REMOTE && docker image inspect teqli-mcp:previous >/dev/null && docker tag teqli-mcp:previous teqli-mcp:current && docker compose up -d --force-recreate app"; }

case "${1:-}" in
status) on "cd $REMOTE && docker compose ps && docker stats --no-stream teqli-mcp"; curl -fsS --max-time 10 "$SITE/healthz"; echo; exit ;;
logs) on "docker logs --tail 100 teqli-mcp"; exit ;;
restart) on "cd $REMOTE && docker compose up -d --force-recreate app"; healthy; exit ;;
rollback) back; healthy; exit ;;
"") ;;
*) sed -n 2,5p "$0"; exit 2 ;;
esac

[[ -z "$(git -C "$ROOT" status --porcelain --untracked-files=no)" ]] || { echo "!! commit first: what ships is the last commit" >&2; exit 1; }
if ! on "test -w $REMOTE && test -x /usr/local/sbin/teqli-mcp-site-install"; then
	to "$HERE/root-setup.sh" "$TEQLI_HOST:teqli-mcp-root-setup.sh"
	echo "Once only: as root on the server, run   bash /home/deploy/teqli-mcp-root-setup.sh   and then this again."; exit 2
fi
if ! on "test -f $REMOTE/teqli-mcp.env"; then
	to "$HERE/teqli-mcp.env.example" "$TEQLI_HOST:$REMOTE/teqli-mcp.env"
	on "chmod 600 $REMOTE/teqli-mcp.env; printf 'TEQLI_SECRET=%s\n' \"\$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')\" >> $REMOTE/teqli-mcp.env"
fi
on "grep -q '^GOOGLE_CLIENT_SECRET=..' $REMOTE/teqli-mcp.env" || { echo "Fill in GOOGLE_CLIENT_SECRET in $REMOTE/teqli-mcp.env on the server, then run this again."; exit 2; }

COMMIT="$(git -C "$ROOT" rev-parse --short=12 HEAD)"; WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
echo "==> building $COMMIT"
mkdir "$WORK/src" "$WORK/ship"
git -C "$ROOT" archive HEAD | tar -x -C "$WORK/src"
(cd "$WORK/src" && scripts/build-web.sh >/dev/null && scripts/build-render.sh >/dev/null && cd editor && pnpm install --frozen-lockfile >/dev/null && pnpm build:agent >/dev/null && pnpm build:chat >/dev/null)
"$WORK/src/mcp/online/deploy/gather.sh" "$WORK/ship/app"
cp "$HERE/Dockerfile" "$WORK/ship/"
echo "==> sending"
on "rm -rf $REMOTE/ship && mkdir $REMOTE/ship"
tar -czf - -C "$WORK/ship" . | on "tar -xzf - -C $REMOTE/ship"
to "$HERE/docker-compose.yml" "$HERE/mcp.teqli.teqpace.com.caddy" "$TEQLI_HOST:$REMOTE/"
on "set -e; cd $REMOTE; if docker image inspect teqli-mcp:current >/dev/null 2>&1; then docker tag teqli-mcp:current teqli-mcp:previous; fi; docker build -q -t teqli-mcp:$COMMIT -t teqli-mcp:current ship >/dev/null; rm -rf ship; docker compose up -d app"
healthy || { echo "!! it doesn't answer; putting the version before back" >&2; on "docker logs --tail 40 teqli-mcp" >&2; back || true; exit 1; }
on "sudo -n /usr/local/sbin/teqli-mcp-site-install"
curl -fsS --retry 10 --retry-delay 3 --retry-all-errors --max-time 10 "$SITE/healthz" && echo " $SITE/mcp is up, at $COMMIT"
