# MockDrop

Unofficial visual concepts for apps, based on user feedback, with voting. Not affiliated with or endorsed by any company shown.

## Local dev
    npm install
    npm run db:local   # create local D1 tables and seed products
    npm run dev        # http://localhost:8788

## Deploy (one time)
1. `npx wrangler login`
2. `npx wrangler d1 create mockdrop` and paste the database_id into wrangler.toml
3. `npm run db:remote`
4. In Cloudflare dashboard: Workers & Pages > Create > Pages > connect this GitHub repo. Build command: none. Output directory: `public`.
5. Pages project > Settings > Bindings: add D1 database binding named `DB` pointing to `mockdrop`.

See STATUS.md for progress.
