# Ideas for later

What still has to be done is kept in two Claude documents, so that Yoran can read and change them on his phone. Read them before starting on something new, and take things off when they are done.

- "KS9 Home: what's next": everything, https://claude.ai/artifact/39qGh2pdCh3ZGTg2BWLyLH
- "Trips in KS9 Home": what is left for trips (V3, on branch `v3`), https://claude.ai/artifact/UnR77xwp5eGSMuR58dLZrU

## Notes for building

- Phone notifications: exact times need a timer service such as Upstash QStash, as the free Vercel plan only runs a job once a day. Web push on the iPhone needs the app on the Home Screen
- Address search: Photon for places and PDOK Locatieserver for Dutch addresses are free, but could not be tested from here
- V3: merge `main` into `v3` after each change to V2. Test it with a separate database: the test copies on Vercel use the live one
