# Gregle Chess

The same Worker serves https://chess.gregle.uk/ and https://gregle.uk/chess/. Keep the scriptless route for chess.gregle.uk/* to bypass the wildcard Gregle router. The two origins share rooms but have separate device storage.

Use Node 22.13 or later. Run `npm ci`, `npm test`, then `npx wrangler dev` or `npx wrangler deploy` from this directory. The build bundles chess.js, generates icons from the knight silhouette and versions the offline shell. Stockfish.js 17.1 Lite runs in a separate browser worker. The server retrieves its pinned WASM from unpkg, verifies the package digest and caches the bytes. The first computer game downloads about 7 MB. The source and licence references are served at /credits.txt.

Two-player and computer games save locally. Online rooms use a SQLite Durable Object per random room code. The first guest to join takes the open seat. Separate browser keys authorise the players. State changes are server-validated, with WebSocket notifications and an HTTP fallback. After seven days of inactivity the room is deleted. The app automatically adjudicates threefold repetition and the fifty-move rule. No accounts or timers are required.
