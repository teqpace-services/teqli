#!/usr/bin/env bash
# Once, as root on the server. Makes /opt/teqli-mcp for the deploy user, and the one command that user may run as root:
# installing mcp.teqli.teqpace.com's Caddy file, which puts the old one back if anything is wrong. Touches nothing else.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "run as root" >&2; exit 1; }
id deploy >/dev/null
install -d -m 750 -o deploy -g deploy /opt/teqli-mcp
cat > /usr/local/sbin/teqli-mcp-site-install <<'EOS'
#!/usr/bin/env bash
set -euo pipefail
NAME=mcp.teqli.teqpace.com.caddy
SRC=/opt/teqli-mcp/$NAME
DST=/etc/caddy/sites/$NAME
LOG=/var/log/caddy/mcp.teqli.teqpace.com.access.log
[[ -f "$SRC" && ! -L "$SRC" ]] || { echo "no $SRC" >&2; exit 66; }
install -d -m 750 -o caddy -g caddy /var/log/caddy
[[ -e "$LOG" ]] || install -m 640 -o caddy -g caddy /dev/null "$LOG"
if [[ -f "$DST" ]] && cmp -s "$SRC" "$DST"; then echo "    $NAME unchanged"; exit 0; fi
BACKUP="$(mktemp)"; had=0
[[ -f "$DST" ]] && { cp -p "$DST" "$BACKUP"; had=1; }
install -m 644 -o root -g root "$SRC" "$DST"
put_back() { if [[ $had == 1 ]]; then cp -p "$BACKUP" "$DST"; else rm -f "$DST"; fi; rm -f "$BACKUP"; }
# Checked with what the running Caddy knows, since other sites' files read their settings from it.
PID="$(systemctl show -p MainPID --value caddy)"; ENVV=()
if [[ -n "$PID" && "$PID" != 0 ]]; then while IFS= read -r kv; do ENVV+=("$kv"); done < <(tr '\0' '\n' < "/proc/$PID/environ"); fi
if ! env "${ENVV[@]}" caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null; then
	echo "!! that doesn't validate; the old file is back" >&2; put_back; exit 1
fi
chown caddy:caddy "$LOG"
if ! systemctl reload caddy; then echo "!! caddy refused it; the old file is back" >&2; put_back; exit 1; fi
rm -f "$BACKUP"
echo "    $NAME installed"
EOS
chown root:root /usr/local/sbin/teqli-mcp-site-install
chmod 755 /usr/local/sbin/teqli-mcp-site-install
echo 'deploy ALL=(root) NOPASSWD: /usr/local/sbin/teqli-mcp-site-install' > /etc/sudoers.d/teqli-mcp-site
chmod 440 /etc/sudoers.d/teqli-mcp-site
visudo -c >/dev/null
df -h / | tail -1
echo "Done. Now run mcp/online/deploy/deploy.sh again on the Mac."
