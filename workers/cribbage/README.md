# Gregle Cribbage

The same Cloudflare Worker serves https://cribbage.gregle.uk/ and https://gregle.uk/cribbage/. The dedicated domain needs its existing scriptless route to bypass the wildcard Gregle router. Keep the trailing slash on the backup address. Device saves and player keys belong to the browser and origin that created them. The two addresses can play each other.

Run `node test.mjs` with Node 22 or newer. Run `node build.mjs` to package the public files and calculate the service worker cache version and script hash. The generated assets.js is ignored. From this directory, `npx wrangler dev` or `npx wrangler deploy` runs the build automatically.

Solo and physical-card games live in local storage. Online games use one SQLite Durable Object per eight-character room code. Only the server deals or scores online. Seat keys stay out of invitation links. The server returns an individual view for each seat. Inactive rooms expire 48 hours after creation, joining or the last accepted move. The client polls while the game is visible. The service worker caches the UI and never caches game requests.
