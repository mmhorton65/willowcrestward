# Plan: Picture-Based Neighbor Questions

Add “name this neighbor” questions alongside existing trivia. Contributors can submit a neighbor’s photo and multiple-choice name options. Photo use requires explicit consent, and images remain private until moderator approval.

## User Flow

1. A contributor chooses either an existing fact question or a neighbor-identification question.
2. For a neighbor-identification question, the contributor enters the neighbor’s name and name choices, uploads a photo, and explicitly consents to its use in the game.
3. The submission is stored as pending. The uploaded image is not available to players.
4. An authenticated moderator previews the pending photo and submission, then approves or rejects it.
5. Once approved, the game can serve the photo and show the name choices without visibly revealing the subject’s name before the player answers.
6. After an answer is selected, the game reveals correctness and the existing friendly fact, then continues with the existing next-question flow.
7. Rejected submissions are removed from moderation, and their uploaded photos are deleted.

## Implementation Steps

1. **Extend the question model** — add a discriminator for fact questions and neighbor-identification questions in `src/data/neighbors.ts`, along with a photo object key/reference and a distinct photo-consent field. Treat existing records as fact questions in the migration and fallback data.
2. **Configure image storage** — create a private Cloudflare R2 bucket and bind it as `PHOTO_BUCKET` in `wrangler.jsonc`. Store uploads under generated keys, not submitted filenames. Accept JPEG, PNG, or WebP up to 5 MB, with server-enforced size and content validation.
3. **Update contributor submission** — extend the form in `src/App.tsx` to select a question type and, for identification questions, collect a photo and separate photo-use consent. Submit multipart `FormData`; preserve the current fact-question form and consent behavior. Use the subject’s name as the correct answer and the choices as neighbor names.
4. **Update submission API and storage** — update `functions/api/neighbor-game.ts` to parse and validate multipart submissions, upload valid photos to R2, and persist the question type, generated object key, and consent through a new D1 migration. Handle partial failures without leaving orphaned uploads or incomplete database entries.
5. **Update moderation** — extend `src/App.tsx` and `functions/api/neighbor-game-admin.ts` so authenticated moderators can preview pending photos and see the question type and photo-consent status. Approval makes the photo eligible for gameplay; rejection deletes the R2 object.
6. **Update gameplay** — update `src/App.tsx` and `src/App.css` to show the photo and name choices without disclosing the neighbor’s name before answering. Preserve the existing feedback, fact reveal, and next-question interaction, and keep fact questions unchanged.
7. **Add controlled image serving** — add an image-serving API path that allows access to approved photos for gameplay and pending photos only for authenticated moderators. Do not expose pending photos or raw bucket keys through public responses.
8. **Document operations** — update `README.md` with R2 bucket creation and local/deployment configuration.

## Critical Files

- `src/data/neighbors.ts` — question and submission types, fallback records.
- `src/App.tsx` — player question rendering, contributor form, and moderator review.
- `src/App.css` — image sizing and layout for player and admin views.
- `functions/api/neighbor-game.ts` — public question retrieval and contributor submissions.
- `functions/api/neighbor-game-admin.ts` — authenticated moderation.
- `functions/api/` — controlled image-serving API path.
- `migrations/` — add a new D1 migration; do not modify an already-applied migration.
- `wrangler.jsonc` — R2 bucket binding.
- `README.md` — bucket provisioning and local/deployment setup.

## Verification

1. Run `npm run build` and `npm run lint`.
2. Confirm existing fact questions still submit and play as before.
3. Submit an identification question with a valid photo and consent; confirm it remains pending and is unavailable to public gameplay before approval.
4. Confirm missing photo consent, unsupported file content, and oversized photos are rejected without leaving an R2 object or database row.
5. Confirm moderators can preview, approve, and reject pending photos. Verify rejected photos are deleted and inaccessible.
6. Confirm approved identification questions show the image and name choices, then reveal the answer and fact through the existing game interaction.
7. Check image layout at mobile and desktop widths.

## Decisions

- Identification questions are mixed into the existing game; existing questions retain their behavior.
- Choices are neighbor names, and the subject’s name is withheld from the visible question until answering.
- Contributors upload images to private R2 storage; D1 stores generated object keys rather than image data.
- Photo-use consent is distinct from existing fact-sharing consent.
- Moderator approval is required before a photo can be accessed by players.
- Rejected uploads are deleted.
- Supported uploads are JPEG, PNG, or WebP, with a 5 MB maximum size.