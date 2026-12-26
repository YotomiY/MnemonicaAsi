# Card Magic Training Suite

Train three things in one place: reading **Butterfly** marked cards, the
**Mnemonica** stack, and the calculations of **Asi Wind's ACAAN**. English and
Spanish, dark and light, phone to desktop.

Next.js · TypeScript · Tailwind CSS · Supabase (login, database, images) · Recharts.
It runs on the free plans of Vercel and Supabase.

There is also a native **iPhone app**: [install it](ios/README.md). It works on its own, or syncs with your account here.

The ACAAN arithmetic and handling follow the book; you can change them in Admin → ACAAN
([rules](docs/ACAAN_RULES.md)).

The Butterfly backs are in `public/cards`. Replace them there or in Admin → Butterfly.

The **Library** is your own repertoire: books, routines, tricks, moves, authors and
notes ([how it works](#the-library)).

## Put it online for free

### 1. Database and login (Supabase)

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor**, paste all of [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) and run it.
   Then do the same with [`supabase/migrations/0002_library.sql`](supabase/migrations/0002_library.sql), for the library.
3. In the **Authentication** settings for the email provider:
   - Turn off **Confirm email**, unless you set up your own SMTP server. Supabase's
     built-in email is for testing: it has a very low limit and may not deliver to
     people outside your Supabase team. New accounts still need your approval.
   - Set the minimum password length to 8.
4. Copy the **Project URL** and the **publishable key** from the API settings.

### 2. Website (Vercel)

1. At [vercel.com/new](https://vercel.com/new), import this repository. The defaults are right.
2. Add two environment variables:

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | the Project URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the publishable key |

   Both are meant to be public. Never add the secret / `service_role` key.
3. Deploy. If you add or change the variables later, redeploy.
4. In Supabase → **Authentication → URL Configuration**, set the Site URL to your
   Vercel address and add `https://YOUR-SITE.vercel.app/auth/callback` to the redirect URLs.

### 3. Create your account straight away

**The first account to register becomes the administrator.** Everyone after that
waits in Admin → Users until you approve them.

### Good to know about the free plans

- Supabase pauses free projects after about a week without activity. Your data is kept;
  restore the project from its dashboard.
- Supabase's free plan stores 1 GB of files, and 50 MB per file. A larger PDF stays in
  the browser where you imported it.
- Vercel's free plan is for personal, non-commercial use.

### Without Supabase

Leave the variables out and the site runs in **local mode**: no login, and each
visitor's data and admin changes stay in their own browser. Good for trying it out.

## The library

- **Import books.** Choose or drop one or more PDFs. The app reads the title, author,
  chapters, cover and page numbers, and finds the book if you already have an entry for it.
- **References.** Each book has a short code. Write it with a page in any text, like
  `CC1 51`, `CC1 48 to 53` or `HU ch. III`, and it becomes a link that opens the PDF at that
  printed page. The book lists everything that mentions it.
- **Page numbers.** Scans rarely start at page 1. If they weren't recognised, open any page
  while reading and type the number printed on it, once.
- **Texts** use light Markdown: `1.` steps, `-` points, `##` headings, tables, `**bold**`.
  `[[Name]]` links to any entry, and the names of your moves link by themselves.
- **Library file.** Export and import everything except the PDFs, as a backup. The newer
  version of each entry is kept.
- **iPhone.** Sign in with the same account in the app and the library, PDFs and training history
  [stay in sync](ios/README.md#sync-with-the-website).

The library is private: with Supabase, only its owner can read it, not even an administrator.
Entries and PDFs are never part of this repository.

## Develop

```bash
npm install
npm run dev        # http://localhost:3000, local mode unless .env.local is set
npm test           # training logic
npm run typecheck
npm run lint
```

Copy `.env.example` to `.env.local` to use Supabase.

## How it is organised

```
src/app                 routes; (app)/ needs a verified user, admin/ an administrator
src/proxy.ts            sends visitors without a session to /login
src/data                cards, Mnemonica stack, settings, default configuration
src/modules/training    questions, session engine, runner, report (shared by all modules)
src/modules/library      books, references, reader, repertoire
src/modules/butterfly | mnemonica | acaan | statistics | settings | admin | auth
src/components          playing cards, answer inputs, clock, form controls
src/services            Supabase clients, storage (cloud or browser)
src/utils               ranges, random order, formulas, export
supabase/migrations     tables, access rules, image storage
tests                   unit tests for everything that calculates
```

- **Accuracy of the stack.** A test rebuilds the Mnemonica from a new deck by faro
  shuffles and compares all 52 positions with `src/data/mnemonica.ts`.
- **Security.** Passwords are handled by Supabase Auth. Row level security in the
  database decides who can read or write what, whatever the browser does: users reach
  only their own data, and accounts that are pending or blocked reach nothing.
- **Timing.** Answers are measured with the browser's high-resolution clock. Time spent
  in another tab is not counted unless there is a time limit.
- **Unsent sessions.** If the connection drops, the session is kept in the browser and
  sent the next time the app opens.
