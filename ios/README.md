# Card Magic for iPhone

A native SwiftUI app with the same three trainers as the website. It works
offline and keeps everything on the phone. **Needs iOS 26 or later**, because it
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
app deletes the history**: export a backup first in *Settings → Your data*.

## Not included

The break calculation and the deck handling of Asi Wind's ACAAN. They have to come
from the original instructions and are not guessed. Enter them in *Settings → ACAAN
rules*; the format is the one in [docs/ACAAN_RULES.md](../docs/ACAAN_RULES.md) and rules
exported from the website can be pasted in.

The phone and the website don't sync. History exported as JSON from the website can
be imported in the app.

## Build it

GitHub builds it on every push that touches the app (`.github/workflows/ios.yml`);
pushes to `main` publish a new release. On a Mac, open `MagicTrainer.xcodeproj` with
Xcode 26. The project has no dependencies.

- `MagicTrainer/Core`: cards, stack, rules, session engine, statistics. No UI; test it with `swift test`, on Linux too.
- `MagicTrainer/App`: screens.
- `MagicTrainerUITests`: plays through the app in the simulator.
- Card photos are shared with the website: `public/cards`.
