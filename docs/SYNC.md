# Sign-in and Google Drive sync

Same design as the other MeeBuilds Applications.

- Sign in: Google popup only, Firebase project `meeket-in`, shared profile `users/{uid}` (nothing else is stored in Firebase). A banned profile is blocked; a failed read is not a ban.
- Drive: tokens come from the MeeForms server (`/api/meegroup/drive-token`), scope `drive.file`. Projects are `.meedraw` files in the user's own Drive. Nothing is stored on a MeeDraw server.
- Sync (`src/cloud/sync.ts`): saves 2.5 s after a change, checks Drive every 15 s and on focus/online, then merges both sides per object (`src/engine/merge.ts`, three-way, tested). A local edit beats a remote delete; if both edited one object, yours is kept and a note says so.
- Sharing: invite by email (Drive permissions), or copy a link `/?drive=<id>`. Files made by someone else need Google's file chooser once (`drive.file` rule).

## Limits (honest)
- Drive has no "upload only if unchanged", so two saves in the same second can overwrite one another; the next poll merges again but one edit can be lost.
- Not real-time cursors; changes arrive within about 15 s.
- Not tested against real Google/Firebase/Drive from the sandbox. Merge logic and ban test are unit-tested.
- `npm audit` reports firebase 11's grpc advisory (fix needs firebase 13, a major bump, same as other MeeBuilds apps).

## Setup needed
1. Add `meedraw.meeket.in` to Firebase Authorized domains.
2. Optional: create a Firebase web app and set `VITE_FIREBASE_APP_ID`.
3. Set `VITE_GOOGLE_API_KEY` (Picker) in Vercel.
4. Vercel project with domain `meedraw.meeket.in`.
