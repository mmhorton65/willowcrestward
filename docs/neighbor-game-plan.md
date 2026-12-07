# Plan: Hidden Neighbor Discovery Game

Build a hidden, mobile-first solo game where approved neighbor trivia is presented as multiple-choice questions. The page will be reachable at `/neighbor-game` (or a configurable secret route), protected by a shared password, and will allow visitors to submit trivia for moderation.

## User Flow

1. Visitor opens the hidden game route.
2. The app shows a password screen that does not reveal the route or password in visible navigation.
3. Password verification happens through a server endpoint; success creates an HTTP-only session cookie.
4. The game presents one neighbor at a time with a friendly prompt and 3-4 answer choices.
5. Selecting an answer updates progress and reveals the neighbor's approved friendly fact, without exposing it as the default answer text.
6. Progress is stored locally in the browser; a reset action starts the game over.
7. An “Add my trivia” form lets a visitor submit a name, organization, question, answer choices, and friendly fact.
8. New submissions remain pending until approved by an authorized moderator.

## Implementation Steps

1. **Add shared data contract** — define the neighbor/profile and submission types in `src/data/neighbors.ts`, with status fields for approved or pending entries.
2. **Add the hidden route** — extend `src/App.tsx` route detection for `/neighbor-game` and `/neighbor-game/*` without adding a card or navigation link.
3. **Build the password gate** — create a focused sign-in state, loading/error states, logout action, and route-level session checking.
4. **Build the game screen** — add question cards, answer selection, correct/incorrect feedback, fact reveal, next question, completion state, and local progress persistence.
5. **Build the submission form** — collect display name, optional organization, prompt, at least one fact, and 2-4 answer options with explicit consent for public display. Validate length and required fields on both client and server.
6. **Add Cloudflare Pages Functions** — add API handlers under `functions/api/neighbor-game.ts` for session login/logout, approved trivia retrieval, and submission creation.
7. **Add moderation storage** — create a Cloudflare D1 migration/table for neighbor entries, configure the D1 binding in `wrangler.jsonc`, and seed one or more example approved entries.
8. **Add moderated administration** — create a protected `/admin/neighbor-game` area or a small password-protected API workflow to list pending submissions and approve/reject them. Keep the generic game password separate from the moderator credential.
9. **Improve privacy and resilience** — rate-limit login/submission attempts, escape/render user content safely, reject blank or oversized text, avoid logging personal details, and return clear API errors.
10. **Document configuration** — update `README.md` and `wrangler.jsonc` guidance for the game password secret, D1 database ID, migration commands, and hidden route.

## Critical Files

- `src/App.tsx` — route detection and top-level game/submission rendering.
- `src/App.css` — game, password, form, completion, and responsive states.
- `src/data/neighbors.ts` — editable and shared neighbor types/content model.
- `functions/api/neighbor-game.ts` — authentication, content retrieval, and submission endpoints.
- `migrations/` — D1 schema for neighbor entries and moderation status.
- `wrangler.jsonc` — D1 binding and deployment configuration.
- `README.md` — setup and operations documentation.

## Verification

1. Run `npm run build` and `npm run lint`; fix only issues caused by this feature.
2. Test locally with `wrangler pages dev` after applying the D1 migration and configuring secrets.
3. Verify wrong password, successful login, refresh persistence, and logout behavior.
4. Play through every question; confirm incorrect/correct feedback and fact reveals are readable and accessible.
5. Submit valid and invalid trivia; confirm validation and pending status.
6. Approve one submission and confirm it appears in the game only after approval.
7. Reject a submission and confirm it does not appear.
8. Check mobile and desktop widths, keyboard navigation, focus states, and reduced-motion behavior.

## Decisions

- Password: server-side environment secret, not frontend-coded text.
- Profile storage: Cloudflare D1 shared across devices and visitors.
- Submission review: moderated; new entries remain pending.
- Scope includes a basic admin moderation surface.
- Scope excludes public profiles, individual accounts, photos, location sharing, or real-time multiplayer.

## Recommended Structure

- Quiz and submission data should use separate approved/pending representations.
- Answer options should be randomized locally per player while preserving stable question IDs.
- Progress should store only visited question IDs and completion state, not submitted personal text.
- The game should degrade to a clear “No approved neighbors yet” state instead of failing or showing empty cards.
