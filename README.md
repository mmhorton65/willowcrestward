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

Create the D1 database and private R2 bucket in the Cloudflare account used to deploy this Pages project:

```bash
npx wrangler d1 create willowcrest-neighbor-game
npx wrangler r2 bucket create willowcrest-neighbor-photos
```

Copy the D1 `database_id` from Wrangler’s output into `wrangler.jsonc`. The configuration binds it as `NEIGHBOR_DB` and expects the R2 bucket `willowcrest-neighbor-photos` as `PHOTO_BUCKET`. Keep the bucket private; do not enable public access or an `r2.dev` URL. Apply the database migrations to local development and the remote database:

```bash
npx wrangler d1 migrations apply willowcrest-neighbor-game --local
npx wrangler d1 migrations apply willowcrest-neighbor-game --remote
```

Configure separate secrets for players and moderators:

```bash
npx wrangler pages secret put NEIGHBOR_GAME_PASSWORD
npx wrangler pages secret put MODERATOR_PASSWORD
```

The game password and moderator password should be different. New submissions remain pending until a moderator approves or rejects them.

Identification questions accept JPEG, PNG, and WebP photos up to 5 MB. Photos require separate contributor consent and remain private until approval. Rejected photos are deleted from R2.

`npm run dev` runs the Vite frontend with sample data. To test Pages Functions with local D1 and R2 storage, run `npm run preview`; the development-only game password fallback is `welcome` and is disabled outside development mode. Pages Functions use the configured D1 and R2 bindings and the secrets from the Pages project.
