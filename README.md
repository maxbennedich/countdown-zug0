# Elisa's birthday countdown

A full-screen countdown for an Android tablet (Galaxy Tab S9 Ultra or Pixel Tablet). It's a plain static web page (canvas + a little DOM), with no build step and no dependencies.

| File | What it is |
| --- | --- |
| `index.html` | page and styles |
| `app.js` | rings, clock, animation, the cake/crown in the middle. Name, birthdate and centrepiece are in `CONFIG` at the top |
| `fonts.css` | Londrina Solid (headline and numbers) + Jost (small labels), embedded as base64 (SIL OFL), so it works offline and from `file://` |
| `manifest.webmanifest`, `sw.js`, `icons/` | lets Chrome install it as a full-screen, offline app |

## Preview on the computer

Open `index.html` in a browser, or serve the folder: `python3 -m http.server 8765`, then go to <http://localhost:8765/>.

Testing options (add to the URL):

- `?fps=1`: frame rate, longest gap between frames, and drawing cost per frame
- `?demo=midnight`, `?demo=last10`, `?demo=birthday`, `?demo=300days`
- `?at=2026-12-15T23:59:50`: start the clock at a given local time
- `?speed=60`: time runs 60× faster, so the minutes ring ticks every second
- `?center=crown` or `?center=cake`: the centrepiece (the cake has one candle per year)

## Putting it on the tablet

Chrome on Android draws the canvas on the GPU and runs `requestAnimationFrame` at the display's refresh rate (120 Hz on the S9 Ultra, 60 Hz on the Pixel Tablet). The page only needs to be served over **https** (or `localhost`). That's what lets Chrome install it as an app, keep the screen on, and cache it for offline use.

**Option A: any static host (simplest to update).** Upload the folder to GitHub Pages, Cloudflare Pages or Netlify. On the tablet, open the URL in Chrome, then ⋮ → *Add to home screen* → *Install*. Launch it from the icon: it opens full screen in landscape, with no browser UI, status bar or nav bar. It also keeps working if the Wi-Fi drops.
Note: a free GitHub Pages site comes from a public repo, and this page contains Elisa's name and birthday.

**Option B: no hosting, over USB.** Turn on USB debugging on the tablet, plug it in, then on the computer:

```sh
python3 -m http.server 8765        # in this folder
adb reverse tcp:8765 tcp:8765      # tablet's localhost:8765 → this computer
```

Open `http://localhost:8765` in Chrome on the tablet and install it as above. Chrome treats `localhost` as secure, so the install, keep-screen-on and offline cache all work. After the first load, the installed app runs without the cable.

## Tablet settings for 11 days on a stand

Either tablet: the page asks Android to keep the screen on while it's open. As a fallback, turn on **Developer options → Stay awake** (while charging).

**Pixel Tablet:** LCD, so no burn-in. Sitting on its dock it stays charged and upright. Its 60 Hz is enough for smooth animation. The dark background looks a little greyer than on OLED, most noticeably in a dark room.

**Galaxy Tab S9 Ultra:** OLED, so deep blacks, but static content can burn in over days.
- **Display → Motion smoothness → Adaptive** (120 Hz). Power saving mode caps it at 60 Hz.
- Keep it plugged in. **Battery → Protect battery** stops charging at 80–85 %, which is kinder to the battery over 11 days on the charger.
- Burn-in: the whole layout drifts by a few pixels every few minutes. Lower brightness helps too.
