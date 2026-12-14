# Karts of Brotherly Shove

*No love lost on Broad Street.*

An original, Philly-themed 3D arcade kart racer that runs in any modern browser. It works on Android and iPhone, and you can add it to your home screen to play like an app.

## What's in this first version

- **Broad Street Run**: north up Broad Street past double-parked cars, a lap around City Hall, then south through the Suds & Shine car wash and over the subway-construction jump.
- **Liberty Bell start**: the bell rings three times. Hit the gas right on the third ring for a rocket start. Too early and you stall.
- **Stadium Court**: fall in the pit or stay off the road too long and the judge gives you two seconds.
- **Betsy Ross** waves a 13-star flag at the finish line.
- **6 drivers**: Joey Flattop, Nonna Rosa, Big Dee, Strutter Sal, Pidge and Meter Marge, plus a racer creator for your own driver and kart.
- **4 karts** (Flattop Grill, Hoagie Roll, Water Ice Cart, Mini Bus), 2 wheel sets, custom paint and license plates.
- **9 items**: Cheesesteak, Six-Foot Hoagie, Trash Can Lid, Pretzel Boomerang, Wooder Balloon, Battery Barrage, Pothole, Mustard Slick and Pigeon Flock.
- **Jawn FM** radio crew calling the race, plus Philly lingo. Drivers and hosts say their lines out loud using the device's built-in voices (each driver has their own pitch and pace).
- **3 difficulty levels** (Plain, Wit, Whiz Wit), auto-gas and steering help.
- **Auto-save** on the device, with a save code to move progress between phones.

Everything is drawn with simple shapes in code and every sound is synthesized, so there are no art or audio files.

## Controls

| Action | Keyboard | Phone |
| --- | --- | --- |
| Steer | Arrows or A/D | ◀ under the left thumb, ▶ under the right (or a joystick, in Settings) |
| Gas / brake | Up/W, Down/S | Auto-gas is on by default, BRAKE button |
| Drift (hold, release for boost) | Space | DRIFT |
| Air trick (tap while flying off a jump; hold ← → to roll, brake to backflip) | Space | DRIFT |
| Use item | E or Shift | ITEM |
| Pause | P or Esc | II button |

Gamepads work too.

## Run it locally

```bash
npm install
npm run dev      # open the URL it prints; --host lets phones on your Wi-Fi join
npm run build    # production build in dist/
```

## Hosting

Pushing to `main` runs `.github/workflows/deploy.yml`, which builds the game and publishes it to GitHub Pages. Turn it on once under **Settings → Pages → Source: GitHub Actions**. Free GitHub accounts can use Pages on public repositories.

## Code map

| File | What it does |
| --- | --- |
| `src/track.js` | Broad Street Run layout, scenery, car wash, ramp and pit |
| `src/race.js` | Kart physics, computer racers, items, laps, Stadium Court |
| `src/models.js` | Karts, drivers, Liberty Bell, Betsy Ross, buses, props |
| `src/data.js` | Drivers, karts, items, difficulty, lingo and radio lines |
| `src/ui.js` | Menus, racer creator, HUD |
| `src/main.js` | Startup, render loop, menu backdrop |
| `public/sw.js` | Offline cache for home-screen play |

## Originality

All characters, items and karts are original. The game uses real public Philadelphia places and local slang, but no real people's likenesses (other than an 18th-century flag-maker cameo), no team mascots or logos, and no brands.
