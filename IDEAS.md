# Ideas for later

## To build


- [ ] V3: trips, on branch `v3`, not on `main` (Yoran, 29 Dec 2026). `main` stays V2 for small changes; merge `main` into `v3` after each one. Built on the branch: the Trip tab, plans with tickets, Other, priors with a deadline. Still to do before it ships as 3.0:
  - tickets and documents open without internet
  - test saving plans with a real database, on a separate copy
  - keep files longer after a trip (now a few days)
  - repeating to-dos pause during a trip, except the ones marked to keep going, like allergy medicine; put on hold, skip or remove the rest; Skipped as a status
  - open questions are in the doc "Trips in KS9 Home"

## Suggested, not decided

- [ ] "Paste a list" box: every line becomes a to-do
- [ ] Phone notifications (parked by Yoran on 28 Dec 2026): morning overview around 8:00, plus a message when a timed item is due; exact times need a timer service such as Upstash QStash. To decide: minutes before an event, and who gets unassigned items
- [ ] Suggest things often added to a list ("mi" gives "milk")
- [ ] Address search inside the app (skipped on 29 Dec 2026): Photon for places and PDOK Locatieserver for Dutch addresses are free, but could not be tested from here
- [ ] Layout for a laptop screen

## Already there

- [x] Priors for events (open or add an event, then "+ Add a prior")
- [x] Priors without a date, also for to-dos without a date
