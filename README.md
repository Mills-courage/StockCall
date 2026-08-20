# StockCall — Voice Inventory

A voice-controlled supply inventory that works in Chrome on your Windows PC and installs
like an app on your Android phone, with stock kept in sync between them.

The app works fully offline on one device with no setup — data just lives in that
browser only. To get **sync between your PC and phone**, follow Part 1 below (about
5 minutes, free, no credit card).

---

## Part 1 — Turn on sync + login (Firebase, free tier)

1. Go to https://console.firebase.google.com and sign in with any Google account.
2. Click **Add project** → name it anything (e.g. "my-shop-inventory") → you can
   skip Google Analytics → **Create project**.
3. In the left sidebar, click **Build → Firestore Database** → **Create database**
   → choose a location close to you → start in **Production mode** → **Enable**.
4. Still in the sidebar, click **Build → Authentication** → **Get started** →
   under "Native providers" choose **Email/Password** → toggle it **Enabled** →
   **Save**. This is what powers the sign-in screen.
5. Go to **Firestore → Rules** and replace the contents with the block below, then
   click **Publish**. This locks stock data to signed-in users only — no one can
   read or write your inventory without an account:

   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /inventory/{doc} {
         allow read, write: if request.auth != null;
       }
     }
   }
   ```

6. Back in the project overview (gear icon → **Project settings**), scroll to
   **Your apps** → click the **</>** (web) icon → nickname it anything → **Register app**.
7. You'll see a code block with a `firebaseConfig` object. Copy just the `{ ... }`
   part — it looks like:

   ```json
   {
     "apiKey": "AIza...",
     "authDomain": "my-shop-inventory.firebaseapp.com",
     "projectId": "my-shop-inventory",
     "storageBucket": "my-shop-inventory.appspot.com",
     "messagingSenderId": "...",
     "appId": "..."
   }
   ```

8. Open StockCall — you'll land on the **Connect** screen. Paste that JSON in and
   hit **Connect**. Do this once per device (PC and phone), using the *same* config
   — that's what links them together.
9. On the first device, click **First time? Create an account** on the sign-in
   screen and set an email + password for your shop. On every other device
   (and every day after), just sign in with those same credentials.

To add a teammate, have them open the app, connect with the same Firebase config,
and either sign in with the shared account or create their own — every account
that signs in shares the same synced inventory.

---

## Part 2 — Get it on your PC and phone

You need to host these files somewhere reachable by a browser. Easiest free option:

**Firebase Hosting (recommended — same project, no extra signup):**
1. Install Node.js if you don't have it, then in this folder run:
   ```
   npm install -g firebase-tools
   firebase login
   firebase init hosting   # choose your existing project, public dir = "." , single-page app = No
   firebase deploy
   ```
2. You'll get a URL like `https://my-shop-inventory.web.app` — open that on both
   your PC and your phone.

**Alternative — GitHub Pages:** push this folder to a GitHub repo and turn on
Pages in the repo settings. Also free.

### Install on Windows
Open the hosted URL in Chrome → click the install icon (⊕) in the address bar →
**Install**. It now opens like a normal app.

### Install on Android
Open the hosted URL in Chrome → tap the **⋮** menu → **Add to Home screen** →
**Install**. It now sits on your home screen like any other app.

---

## Using it — voice commands

Tap the mic and speak naturally. Recognized patterns:

| Say | Does |
|---|---|
| "Add 12 boxes of gloves" | Adds 12 to Gloves, or creates it if new |
| "Remove 5 masks" / "Use 3 mops" | Subtracts stock |
| "How many gloves do we have" | Reads back the current quantity out loud |
| "Set price of gloves to 4.50" | Updates the unit price |
| "Delete gloves" | Removes the item entirely |

You can also add, edit, and delete items with the **+ Add item** button and by
tapping any row — useful for setting category and low-stock alert level, which
aren't set by voice.

Voice recognition uses Chrome's built-in speech engine, so it needs Chrome (or
Edge) and an internet connection. Everything else (viewing/editing stock) works
fully offline once the app is installed.

## Notes
- Low-stock items get an amber highlight once quantity drops to or below the
  "low-stock alert" number you set on that item.
- The total value stat is quantity × price summed across everything in stock.
- Tap the **⚙** icon any time to see who's signed in, sign out, or fully
  disconnect this device from the Firebase project.
- Each stock change records which signed-in email made it, in case you ever
  want to build a change log later.
