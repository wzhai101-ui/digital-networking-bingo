# Digital Networking Bingo

A mobile-first, no-login networking game for approximately 50 participants. It includes:

- a randomized 3 x 3 participant card;
- name capture with a two-squares-per-person limit;
- server-verified Bingo detection;
- a colorful host screen with QR code, countdown, and anonymous live totals;
- facilitator controls for opening, starting, finishing, and resetting the event;
- a Supabase backend that stores only display names and temporary game progress.

The app has no build step or runtime package dependencies. It can be hosted as a static website. When Supabase is not configured, it runs in local demo mode using browser storage.

## Files and pages

| Page/file | Purpose |
|---|---|
| `index.html` | Participant mobile game |
| `host.html` | Main-screen QR code, countdown, and live totals |
| `admin.html` | Facilitator controls |
| `config.js` | Public deployment configuration |
| `prompts.js` | English statement pool and card generation |
| `supabase/schema.sql` | Database tables and secured RPC functions |

## Preview locally

From this folder, run:

```powershell
python -m http.server 8080
```

Then open:

- participant: `http://localhost:8080/`
- host: `http://localhost:8080/host.html`
- facilitator: `http://localhost:8080/admin.html`

The unconfigured app shows demo mode. Open all three pages in the same browser profile so they share local demo data. No facilitator PIN is required in demo mode.

## Configure shared live data

Because participant phones may use different networks, the deployed site and Supabase project must both be publicly reachable over HTTPS.

1. Create a Supabase project.
2. Open **SQL Editor** and run all of `supabase/schema.sql`.
3. Before publishing, change the default facilitator PIN by running:

   ```sql
   update public.bingo_events
   set admin_pin_hash = crypt('YOUR-NEW-PIN', gen_salt('bf'))
   where slug = 'talent-talk-2026';
   ```

4. In Supabase, open **Project Settings → API**.
5. Copy the project URL and the public anonymous key.
6. Update `config.js`:

   ```js
   window.BINGO_CONFIG = {
     SUPABASE_URL: "https://YOUR-PROJECT.supabase.co",
     SUPABASE_ANON_KEY: "YOUR-PUBLIC-ANON-KEY",
     EVENT_SLUG: "talent-talk-2026",
     JOIN_URL: "https://YOUR-PUBLIC-SITE.example/",
   };
   ```

The anonymous key is designed for browser use. Never put the Supabase service-role key in this application.

## Deploy the static website

### Vercel

1. Create a new Vercel project.
2. Upload or import this folder.
3. Use **Other** as the framework preset.
4. Leave the build command empty.
5. Set the output directory to `.` if Vercel asks for one.
6. Deploy, then update `JOIN_URL` in `config.js` to the final public URL and deploy again.

Any approved static host that serves these files over HTTPS will also work, including Azure Static Web Apps.

## Event operation

### Before the session

1. Change the facilitator PIN.
2. Open the public participant URL on both a company-managed and a personal phone.
3. Confirm that the QR code on `host.html` opens the correct public URL.
4. Run a small pilot with 8–10 people.
5. In `admin.html`, select **Reset all data** after the pilot.

### During the 15-minute activity

1. Display `host.html` on the main screen.
2. Let participants scan and join while status is **Joining**.
3. In `admin.html`, choose **Start countdown** when networking begins.
4. Use **Finish game** when time is called.
5. Invite Lindsay and George to share one memorable connection.

### After the session

Use **Reset all data** to delete all participant cards and entered first names. This preserves the event configuration but clears temporary player data.

## Data and access design

- Participants provide a display name only; no account or email is collected.
- A random private token stored on the participant device protects progress updates.
- Public browsers cannot directly read event, player, or stats tables.
- The host reads only aggregate totals through a database function.
- Facilitator actions are validated against a one-way PIN hash in the database.
- No individual name is shown on the host screen.

## Customization

- Edit statements in `prompts.js`.
- Adjust the Golden Square probability in `createBingoCard()`; it defaults to 12%.
- Adjust the observable-statement probability; it defaults to 45%, with at most one per card.
- Change colors and layout in `styles.css`.
- To change the event slug, update both the seeded database event and `EVENT_SLUG` in `config.js`.

## Third-party notice

The local QR generator in `vendor/qrcode.min.js` is qrcode.js, distributed under the MIT license. Its license is preserved in `vendor/qrcode.LICENSE`.
