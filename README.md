# ABC SDN BHD — Sales Action System

```bash
npm run dev
```

Open http://localhost:3001 and sign in with your Supabase account.

## Ask Sales AI

Put a key from https://aistudio.google.com/apikey in `.env.local` as `GEMINI_API_KEY=...`, then restart.
`GEMINI_MODEL` is optional (default `gemini-3.5-flash-lite`).
Each question sends the lead data (not contact names, emails or phones) to Google.

## Data and login (Supabase)

- Project `sales-action-system` (ref `myeeoifgiwoybpsmckwn`, Singapore). Settings go in `.env.local`, see `.env.example`.
- Tables: `team_members`, `leads`, `activities`. Schema and access rules are in `supabase/migrations/`.
- The first data came from `data-sample/sales_action_system_sample.csv` through `supabase/seed.sql`. The app no longer reads the CSV.
- Only a login linked to an active row in `team_members` can see anything.
- Only a Sales Manager can delete a lead. Everyone on the team can add and edit leads.
- Activity history cannot be edited or erased. Ask Sales AI is limited to 15 questions a minute and 200 a day per person.
- Web protections (security headers) are in `next.config.ts`.
- A Sales Manager adds, edits and deletes users. That runs in the `manage-users` function: `supabase functions deploy manage-users --use-api`.
- Figures are calculated as at `DATA_DATE` in `src/lib/sales.ts` (13 Nov 2026), and new activities are dated the same. Set it to `""` for the real date.

Rules for Today's Actions and At-Risk Revenue are in `src/lib/sales.ts`.

## Telegram bot

- Only accounts a Sales Manager has linked (Team Activity page) get any data. A new person messages the bot, gets an account number, and the manager links the account with that number.
- `today` lists their actions; `done ACME, next follow-up 20 Nov` updates that lead; anything else is answered like Ask Sales AI.
- Same rules as the dashboard (`src/lib/sales.ts`), including `DATA_DATE`.
- Code: `src/lib/telegram-bot.ts` and `src/app/api/telegram/route.ts`. Links are stored in `telegram_chats`; delete a row to unlink a lost phone.
