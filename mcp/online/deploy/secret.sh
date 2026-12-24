#!/usr/bin/env bash
# On the server, as deploy, after root-setup.sh: asks for Google's client secret, shows nothing of it, and keeps it in teqli-mcp.env.
set -euo pipefail
F=/opt/teqli-mcp/teqli-mcp.env; umask 077
[[ -w /opt/teqli-mcp ]] || { echo "Run teqli-mcp-root-setup.sh as root first."; exit 1; }
read -rsp "Paste the Google client secret and press Return (nothing shows): " S; echo
[[ "$S" =~ ^[A-Za-z0-9_-]{20,}$ ]] || { echo "That doesn't look like a client secret. Nothing was changed."; exit 1; }
T="$(mktemp /opt/teqli-mcp/.env.XXXXXX)"
{ grep -vE '^GOOGLE_CLIENT_SECRET=' "$F" 2>/dev/null || cat "$HOME/teqli-mcp.env.example" | grep -v '^GOOGLE_CLIENT_SECRET='; printf 'GOOGLE_CLIENT_SECRET=%s\n' "$S"; } > "$T"
grep -q '^TEQLI_SECRET=' "$T" || printf 'TEQLI_SECRET=%s\n' "$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')" >> "$T"
chmod 600 "$T"; mv "$T" "$F"
echo "Kept. Tell Claude it's done."
