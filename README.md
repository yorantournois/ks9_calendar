# KS9 Home

A shared calendar and to-do list for our home, made for phones. Next.js on Vercel, data in Postgres (Neon).

- **Home**: what is still open, today, the next six days, and to-dos without a date
- **Calendar**: month view with the plan for each day
- **To-do**: lists per category, with quick add and linked priors
- **Completed** (from To-do): what was ticked in the past 7 days; after that, one-time to-dos are deleted. Past one-time events are deleted after a day
- **Board**: to-dos in columns by status (open, in progress, blocked, scheduled, closed); drag to change
- **Posteriors**: a to-do or event that waits under its parent and starts when that is done; by default the app then asks for the date and details
- To-dos can have a deadline, with or without a start day
- **Lists**: groceries and other lists, loose or linked to a to-do, event or prior; a linked list clears at the end of the day it is ticked
- **Details**: booking numbers, codes, photos and PDFs on a to-do or event, and favourite **places** (in the Lists tab) to pick as a location
- **Bundles**: to-dos grouped as one task, ticked together or one by one
- Words per category (Edit categories) that pick the category of a new to-do
- Events can be a **birthday** (every year, with a separate event for the celebration) or a **trip**
- Events and to-dos can have priors: linked to-dos that must happen some hours or days before ("Charge the car", 24 hours before)

## Put it online

1. In Vercel, import this GitHub repository as a project.
2. In the project, open **Storage**, create a **Neon** Postgres database in Frankfurt and connect it. This sets `DATABASE_URL`.
3. Under **Settings > Environment Variables**, add `HOUSE_PASSWORD`. Use a long one: the app is on the public internet.
4. For photos and PDFs: open **Storage** again, create a **Blob** store with access set to **Private**, and connect it to the project. Files are deleted within a few days after their to-do or event is gone. Without a store everything else works.
5. Optional: set `PICKUPS_URL` to the iCal link of your waste calendar (GAD). Pick-up days then appear by themselves, checked every night, and every six hours while the app is used.
6. Redeploy. The tables are created on first use.

Changing `HOUSE_PASSWORD` and redeploying signs every phone out.

## Work on it

Copy `.env.example` to `.env.local`, fill it in, then run `npm install` and `npm run dev`. Tests: `npm test`.

## Versions

The number at the bottom of Home is in `lib/version.ts`. It comes from the list of what was added, which also fills the popup behind that number. Add a line on top and raise the last part with every push to `main` (2.5 becomes 2.6), and the first part only for a new version (3.0), which also gets its own branch.

- `main` is what is live. Every push to it updates the app.
- `v0` (28 December 2026), `v1` (29 December 2026: deadlines, statuses, board, posteriors) and `v2` (29 December 2026: locations, favourite places, details with files, repeat symbol, pick-up days) are saved copies that do not change.
- `v3` is being worked on: trips. It is not live; `main` is still V2 and gets merged into it.

To go back, deploy one of those branches to production. Newer versions only add to the database, so an older one keeps working on it and nothing gets lost when moving forward again.

## Notifications

A phone turns them on in Settings, at the top of Home. Its address is kept in the table `phones`; the keys to send with are made once and kept in `settings`, so nothing has to be set in Vercel. `public/sw.js` only shows notifications and keeps nothing of the app. On an iPhone it only works from the Home Screen.

## Reminders

`remind` on an item or prior is a number of minutes before it (see `lib/remind.ts`). After every change, and every night, `lib/reminders.ts` puts the reminders of the next 26 hours in a queue of Vercel (topic `reminders`), each with a delay. When one comes out, `app/api/remind` looks again whether it still counts and sends it once. The table `reminders` remembers what is queued and sent.

## Repeats that restart

With `restart` on, ticking a repeating to-do late moves its first date to one period after the day it was done (`lib/late.ts`). `done.was` keeps the old and new first date, so that unticking puts the schedule back.
