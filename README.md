# Willow Crest Church Directory

A lightweight, mobile-first ministry directory for Willow Crest Church. Attendees can scan a QR code or tap an NFC link to quickly find ministry information and the latest shared document.

## Run locally

```bash
npm install
npm run dev
```

Check the production build with `npm run build`.

## Update organization content

Edit the `organizations` array in [`src/data/organizations.ts`](src/data/organizations.ts). Each entry contains the organization name, category, description, icon, accent color, Google Doc preview URL, meeting time, and location. Use a Google Docs `/preview` URL for the embedded document.

The app uses `/` for the home page and `/organization/:id` for each ministry detail page. Configure your production host to serve `index.html` for these routes.

## Hidden neighbor game

The solo neighbor trivia game is available at `/neighbor-game`. It is not linked from the public directory. `/neighbor-game/admin` opens the separate moderator queue.

### Cloudflare setup

Create a D1 database and apply the migration:

```bash
npx wrangler d1 create willowcrest-neighbor-game
npx wrangler d1 migrations apply willowcrest-neighbor-game --local
npx wrangler d1 migrations apply willowcrest-neighbor-game
```

Replace `database_id` in `wrangler.jsonc` with the ID returned by `wrangler d1 create`. Configure separate secrets for players and moderators:

```bash
npx wrangler pages secret put NEIGHBOR_GAME_PASSWORD
npx wrangler pages secret put MODERATOR_PASSWORD
```

The game password and moderator password should be different. New submissions remain pending until a moderator approves or rejects them.

For local preview, run `npm run dev` and use `welcome` as the development-only game password. This fallback is disabled outside development mode. Cloudflare Pages Functions require `npm run preview` after a production build and are supplied the D1 and secret bindings from the Pages project.
