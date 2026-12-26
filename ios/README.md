# Card Magic for iPhone

A native SwiftUI app with the same three trainers and library as the website. It works
offline, and syncs with your website account if you sign in. **Needs iOS 26 or later**, because it
uses Apple's Liquid Glass.

## Install it

1. Download `CardMagic.ipa` from the latest
   [release](https://github.com/YotomiY/MnemonicaAsi/releases).
2. Install it with a sideloading tool, which signs it with your Apple ID:
   - **Sideloadly** (Windows or Mac): connect the iPhone by cable, drop the IPA in, press Start.
   - **AltStore / SideStore**: open the IPA from *My Apps → +*.
3. On the iPhone, trust your Apple ID in *Settings → General → VPN & Device Management*
   and turn on *Settings → Privacy & Security → Developer Mode* if iOS asks for it.

With a free Apple ID the app stops opening after 7 days. Install it again over the
old one (or let AltStore/SideStore refresh it) and your history stays. **Deleting the
app deletes the history, the library and its PDFs**: export a backup first in *Settings → Your data*, and the
library in *Library → ⋯*.

## Good to know

The ACAAN rules follow the book. Change them in *Settings → ACAAN rules*
([format](../docs/ACAAN_RULES.md)).

The **Library** tab holds your books, routines, tricks, moves, authors and notes. Import
PDFs with **+**, or share one to Card Magic from Files. Write a book's code and a page
in any text (`CC1 51`) and it opens the book there. More in the [main README](../README.md#the-library).

## Sync with the website

*Settings → Sync with the website*: type the address of your site (for example
`my-site.vercel.app`) and the email and password of your account there. The library, its PDFs
and the training history are then the same on both.

- It syncs when the app opens, after each change, and once a minute while it is open. The website
  shows changes from the phone when you return to its tab, or within a minute.
- If an entry was changed on both, the later change is kept. A change wins over a deletion.
- PDFs are sent and downloaded over Wi-Fi unless you allow mobile data. Opening a book downloads
  it at once on any connection. PDFs over 50 MB stay on the device where you added them.
- Settings, stack order and ACAAN rules don't sync.
- The password is not stored. The sign-in is kept in the iPhone's Keychain.
- The website needs a Supabase project with `0002_library.sql`, and the latest version deployed.

Without an account, history and library files exported from one can be imported in the other.

## Build it

GitHub builds and tests it for pull requests, and every change to it on `main`
publishes a new release (`.github/workflows/ios.yml`). On a Mac, open `MagicTrainer.xcodeproj` with
Xcode 26. The project has no dependencies.

- `MagicTrainer/Core`: cards, stack, rules, session engine, statistics, library, sync. No UI; test it with `swift test`, on Linux too.
- `MagicTrainer/App`: screens.
- `MagicTrainerUITests`: plays through the app in the simulator.
- Card photos are shared with the website: `public/cards`.
