# Call Break — Custom Rules

A browser-based Call Break card game with computer opponents and online multiplayer. The project keeps the game rules in one canonical location and uses an authoritative server for online matches.

<p align="center">
  <a href="https://call-break-nine.vercel.app/"><strong>▶ Play the live game</strong></a>
</p>

**Live demo:** https://call-break-nine.vercel.app/

## Features

- **Play against computer players:** AI opponents make decisions using only the information available to their own seat.
- **Online multiplayer:** Game actions are handled by the authoritative server rather than trusting the client.
- **Reconnect-friendly play:** If a player is offline for 75 seconds, a computer takes over that seat and continues playing until the player returns.
- **Host handover:** Lobby host rights pass to another player when the current host is unavailable.
- **Custom game rules:** The rules engine is maintained in one canonical source so client and server logic can stay in sync.

## Tech stack

- React 19
- Vite 6
- JavaScript (ES modules)
- Supabase (database, authentication and Edge Functions)

## Project structure

| Path | Purpose |
| --- | --- |
| `src/game` | Canonical game rules — the only source of game logic |
| `src/ai` | Computer-player logic; each AI receives only its own seat's view |
| `src/server` | Authoritative online-game logic |
| `src/pages` | Application pages |
| `src/components` | Reusable React UI components |
| `src/hooks` | React hooks, including game and audio behavior |
| `supabase` | Database migration and Edge Function |
| `tests-db` | Database security tests |

**Important:** When you change rules in `src/game`, run `npm run sync` to copy the canonical logic to the server before deploying the Supabase Edge Function. This avoids the client and server running different rule versions.

## Run locally

### Requirements

- Node.js 20 or newer
- npm (included with Node.js)

### Install and start

```bash
npm install
npm test
npm run dev
```

Vite prints a local URL (usually `http://localhost:5173`). Open it in your browser.

### Production build

```bash
npm run build
npm run preview
```

### Sync game rules

After changing files in `src/game`, run:

```bash
npm run sync
```

For online play, deploy the updated Supabase Edge Function after syncing. See [HOSTING.md](HOSTING.md) for the full setup and deployment walkthrough.

## Tests

Run the automated application tests:

```bash
npm test
```

Database security tests require a local PostgreSQL instance:

```bash
bash tests-db/run.sh
```

## Hosting and environment setup

The deployment guide covers Supabase setup, database migration, Edge Function deployment, GitHub, and Vercel hosting:

**[Read the hosting guide](HOSTING.md)**

The deployed game is available here:

**[https://call-break-nine.vercel.app/](https://call-break-nine.vercel.app/)**

## Contributing

1. Make changes in the appropriate folder.
2. Keep `src/game` as the single source of truth for game rules.
3. Run `npm test` before submitting changes.
4. If game rules changed, run `npm run sync` and redeploy the server function.
5. Run `npm run build` to verify the production build.

---

Have fun playing Call Break!
