# Call Break (custom rules)

`npm install`, `npm test`, `npm run dev`. Hosting steps: see HOSTING.md.
Database security tests (needs local PostgreSQL): `bash tests-db/run.sh`.

- `src/game` rules (the only copy of the logic; `npm run sync` copies it to the server)
- `src/ai` computer players, which only see their own seat's view
- `src/server` authoritative online game logic
- `src/pages`, `src/components`, `src/hooks` React app
- `supabase` database migration and Edge Function

If a player is offline for 75 seconds, the computer plays for them until they return,
and lobby host rights pass to another player.
