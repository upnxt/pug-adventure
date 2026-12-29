# Ollie's Adventure

**[Play it](https://upnxt.github.io/pug-adventure/)**

A cozy isometric exploration game starring a pug who follows their nose: through the back yard, the street, the park, the shops, the farm, the ocean, a forest at dusk, and home at night, where the amazing smell turns out to be the pug's own birthday cake.

It's made for children who can't read yet, so nothing on screen is written in words. The pug and the cat think and talk in pictures, which are snapshots of the game's own models. Keep it that way when adding things. Names in `story.js` are only for screen readers.

```bash
npm install
npm run dev
```

The game is at `/`. It doesn't reload by itself when a file is saved, so nobody's game gets interrupted: refresh to see changes. The pug on a turntable, with a button for every animation, is at `/viewer.html`. Every sound is at `/sounds.html`.

Every push to `main` is tested, built and published by `.github/workflows/publish.yml`.

There's a first-person view with no button for it: in development, run `__game.seeThroughEyes(true)` in the console. There, tapping and dragging still work, and so do the arrow keys or WASD. The space bar sniffs whatever's in front, or hops off the skateboard.

| Where | What |
|---|---|
| `models/*.sculta` | The pug's shape: body, head, and tail, collar and tag |
| `models/yard.sculta`, `street.sculta`, `park.sculta`, `shops.sculta`, `farm.sculta`, `ocean.sculta`, `forest.sculta`, `home.sculta` | Everything in each place |
| `models/rig.bd` | Skeleton and skin weights |
| `src/game/story.js` | The smells and how finding them moves things along |
| `src/game/place.js` | What every place can do: layout, things to tap, where the pug fits |
| `src/game/yard.js`, `street.js`, `park.js`, `shops.js`, `farm.js`, `ocean.js`, `forest.js`, `home.js` | Each place: where things go and what happens at them |
| `src/game/animal.js`, `cat.js`, `bigdog.js`, `ducks.js`, `sheep.js`, `lamb.js`, `cow.js`, `hens.js`, `turtle.js`, `hedgehog.js`, `owl.js`, `skunk.js` | The other animals and their moods |
| `src/game/pugeyes.js` | Seeing through the pug's eyes: the camera, and looking around |
| `src/game/beyond.js` | Neighbours, hills and sky past the edges of each place, for when you're down there |
| `src/game/people.js` | Kids, grown-ups and grandma, who chase the pug and send it back to the start of the place if they catch it |
| `src/game/merry.js` | The merry-go-round, and riding it |
| `src/game/hydrant.js` | The fire hydrant, which bursts when it's sniffed |
| `src/game/sea.js` | The beach and the water: how deep it is, waves, foam and ripples |
| `src/game/fishing.js` | The rod on the dock, and tapping at the right moment |
| `src/game/fireflies.js` | Swarms of fireflies: shy at home, then round the pug once they're freed |
| `src/game/party.js` | Everyone who comes to the surprise party: where they hide, where they end up, and their hats |
| `src/game/pace.js` | Draws a little less sharply on huge screens, and on computers that can't keep up |
| `src/game/save.js` | Remembers the game in the browser, and forgets it when asked to start over. Each place's `restore()` puts things back how the story says they were: anything new that changes for good needs a line there |
| `src/game/puppy.js` | The baby pugs, one in the yard's yellow boots and one in the street's mailbox, who follow and copy the big one |
| `src/game/skating.js` | How a skateboard rolls, for the pug and for the baby on its mini one |
| `src/game/squirrel.js` | Peeks from the yard's tree, gets chased, rides on the pug around the yard for up to five minutes |
| `src/game/planes.js`, `treats.js` | Planes now and then, because the real pug hates them. Every fourth is golden and drops treats that make the pug faster |
| `src/game/pictures.js`, `src/game/hud.js` | Picture snapshots, bubbles, the sticker book |
| `src/game/main.js` | Taps, the big sniff, moving between places, the frame loop |
| `src/pug/motions.js` | Every animation: trot, sniff, sneeze, dig, eat, bark, skateboard and more |
| `src/sound/tunes.js`, `music.js` | A calm tune for each place, and the instruments that play them |
| `src/sound/metal.js` | The skateboard's song, which is not calm. It's original: don't swap in a real band's song without a license |
| `src/sound/samples.js` | Real recordings, with where each came from. `scripts/cut-sounds.py` cuts them out of `recordings/` |
| `src/sound/synth.js` | Sounds made in code, and how loud each one is (`MIX`) |
| `src/pug/tickle.js` | What makes the pug sneeze, and how often |
| `src/pug/coat.js` | Fur colours and markings, matched to photos of the real pug |
| `src/pug/pug.js` | Puts the model together and poses it |

`npm run models` rebuilds `public/models` after a change in `models/`. It uses [sculta](https://github.com/wrong-nebula/sculta) (GPL) and [BoneDry](https://github.com/wrong-nebula/bonedry) (MIT). Neither is part of the built game.

## Phone apps (iPhone, iPad and Android)

The same game, wrapped with [Capacitor](https://capacitorjs.com). After changing the game, copy it into both apps:

    npm run build && npx cap sync

Then open `ios/App/App.xcodeproj` in Xcode, or the `android` folder in Android Studio, and press Run.
On a phone the save is also kept in the app's own storage (`src/game/phone.js`), so the phone can't clear it to make room.

### Selling it

The yard and the street are free. One non-consumable purchase, `com.blindsignals.olliesadventure.allworlds` at $1.99, opens the other six worlds (`src/game/unlock.js`).
A grown-up has to pass a check first: tap a number written as a word. The website asks for nothing and stays fully open.

To make it real, create that exact product in **App Store Connect** (In-App Purchases → Non-Consumable, Family Sharing on) and in the **Google Play Console** (Monetize → One-time products), each priced at $1.99.

Trying it without paying:
- **In a browser:** `npm run dev`, then open `http://localhost:5188/?store=pretend`.
- **On the iPhone simulator:** run from Xcode. The App scheme uses `ios/App/Products.storekit`, Xcode's pretend store.
- **On Android:** add yourself as a licence tester in the Play Console, then install a build from its internal testing track.
