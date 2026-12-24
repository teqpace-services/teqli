# Teqli for Claude, online

`https://mcp.teqli.teqpace.com/mcp`: the connector anybody can add in Claude. The tools are the same as on a computer
([tools.js](../tools.js)); designs are in the person's own Google Drive, stored the way the editor stores them.

- `server.js` the web and the tools, `signin.js` signing in, `seal.js` sealed notes, `drive.js` Google Drive, `pool.js` and
  `worker.js` the drawing and checking, `page.js` the pages a person sees.
- **It keeps nothing.** Google's permission goes to the person's Claude, encrypted with `TEQLI_SECRET`. Change that and
  everyone has to connect again.
- Only Claude's own return addresses are accepted, and our page always asks first, whatever Google remembers.
- Google can't refuse a save that crosses another. `drive.js` looks for that after each save, and joins the two.
- Run one copy of it only: sign-in codes, turns and fair shares are in memory.

`node --test test/online.test.mjs` runs it all with a pretend Google. `node ../test/host.mjs 4191 online` shows it in a pretend
Claude, and `node tests/chat-online.mjs` in `editor/` uses that by hand.

## Put it online

1. Point `mcp.teqli.teqpace.com` at the server.
2. In Google Cloud (`teqli-518512`), open the client "Teqli website", add the return address
   `https://mcp.teqli.teqpace.com/google/callback`, and make a client secret.
3. `TEQLI_HOST=deploy@address deploy/deploy.sh`. It says when something has to be done by hand: `root-setup.sh` once as
   root, then `secret.sh`, which asks for the client secret and keeps it in `teqli-mcp.env`.

`deploy.sh status`, `logs`, `restart` and `rollback` do what they say.
