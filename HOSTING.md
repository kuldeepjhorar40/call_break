# Host Call Break for free

Menu names on Supabase, Vercel and GitHub change from time to time; look for the closest match.

## A. Run it on your computer

1. Install Node.js LTS from https://nodejs.org (this also installs `npm`).
2. Unzip the project, open a terminal in the `call-break` folder.
3. Run `npm install`, then `npm test`, then `npm run dev`.
4. Open the address it prints (usually http://localhost:5173). "Play vs computer" works now.

## B. Supabase (accounts, friends, online play)

1. Sign up at https://supabase.com and create a **New project**. Pick the Mumbai region if you play from India. Save the database password.
2. **Authentication > Sign In / Providers > Email**: keep Email enabled and turn **Confirm email** off.
3. **SQL Editor > New query**: paste all of `supabase/migrations/001_init.sql` and press **Run** (once).
   This creates the tables, Row Level Security, server functions and Realtime. Nothing else to configure.
4. Deploy the game server. In your project folder (the project ref is the part before `.supabase.co` in your project URL):

       npm run sync
       npx supabase login
       npx supabase link --project-ref YOUR_PROJECT_REF
       npx supabase functions deploy game

   If it asks for Docker, run `npx supabase functions deploy game --use-api`.
   Keep `supabase/config.toml`: the function checks the signed-in user itself.
5. Copy the **Project URL** and the **publishable key** (`sb_publishable_...`, under Settings > API Keys).
6. Copy `.env.example` to `.env.local`, fill in both values, and restart `npm run dev`.

**Never** put the secret key (`sb_secret_...`) or `service_role` key in `.env.local`, Vercel or GitHub.
Supabase gives it to the Edge Function automatically.

## C. GitHub

1. Sign up at https://github.com, install Git (https://git-scm.com), and create a new **empty** repository.
2. In the project folder:

       git init
       git add .
       git commit -m "Call Break"
       git branch -M main
       git remote add origin https://github.com/YOUR_NAME/call-break.git
       git push -u origin main

## D. Vercel (public URL)

1. Sign up at https://vercel.com with your GitHub account.
2. **Add New > Project**, import the repository. Framework: **Vite** (detected automatically).
3. Under **Environment Variables** add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
4. Press **Deploy**. You get a URL like `https://call-break-xyz.vercel.app`.
5. In Supabase, **Authentication > URL Configuration**, set **Site URL** to that address.

If you change a variable later, redeploy. After changing anything in `src/game`, `src/ai` or
`src/server`, run `npm run sync` and deploy the function again, or the server keeps the old rules.

## E. Test with four players

Use four devices, or four different browsers / browser profiles (two private windows of the
same browser share one login).

1. Each creates an account and a username.
2. Player 1: **+ Add Friend**, search the other three, send requests. They accept.
3. Player 1: **Create a squad**, **Invite** each friend (invitations last 2 minutes).
4. Friends accept and press **I am ready**. Player 1 starts.
5. Try: refresh one phone mid-game; close one for 2 minutes (the computer plays for them).

Share your Vercel URL with friends.

## Free limits (checked December 2026, confirm on the official pricing pages)

| Service | Free allowance | When exceeded |
|---|---|---|
| Supabase | 2 active projects, 500 MB database, 5 GB egress, 500,000 function calls, 2 million realtime messages, 200 live connections, 50,000 monthly users | Warning and grace period, then the project can be restricted. A database over 500 MB can block API requests. |
| Vercel Hobby | 100 GB transfer, 1 million CDN requests per month; personal, non-commercial use | The feature pauses, usually for up to 30 days |
| GitHub | Free repositories | Not a concern for this project |

- **A free Supabase project is paused after about a week of little activity.** Sign-in and online play stop until you restore it in the dashboard. Playing the computer still works.
- Rough estimate, not measured: one 7-round match with 4 people uses about 450 function calls and 1,800 realtime messages, so about 1,000 such matches a month.
- I don't expect either Supabase or Vercel to ask for a credit card on the free plan, but I could not confirm this from their pages.

Sources:
[Supabase free plan summary (third party)](https://ployz.dev/blog/is-supabase-free) ·
[Supabase API keys](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys) ·
[Vercel Hobby](https://vercel.com/docs/plans/hobby)
