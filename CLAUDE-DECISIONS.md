# Tap Tones - how things work, and why

Decisions that aren't obvious from the code, by feature. The ground rules are in [CLAUDE.md](CLAUDE.md), and the history is in git. Keep this up to date when a decision changes, but don't describe what the code already makes clear.

## What is measured

- One mode at a time, chosen by the user. The plate is held on a nodal line of that mode and tapped where the mode moves most, so that it rings louder than the others. Finding all three modes in one tap isn't a goal, as holding the plate for one mode dampens the others.
- The search ranges (`FREQUENCY_RANGES_BY_MODE`) are wide and overlap, as plates start out thick and stiff, and every mode gets lower as wood is removed. Erik Jansson measured one front plate while thinning it, which the tests use too:

| | Mode 1 | Mode 2 | Mode 3 | Mode 4 | Mode 5 |
| --- | --- | --- | --- | --- | --- |
| 4 to 5 mm | 125 | 238 | 342 | 367 | 426 |
| 2.8 mm | 85 | 156 | 249 | 260 | 348 |

- So modes 3 and 4 can be in the range for mode 5 (thick plate) or mode 2 (finished plate), and the range alone can't tell them apart. The page picks the strongest peak, and the user can choose another one in the graph.
- The default targets for the front plate (90, 150 and 350 Hz) are what the user was taught in violin making school: 85 to 95, around 150, and around 350 Hz. The back plate has none, as we have no such numbers for it yet. Jansson's averages for untuned backs are 112, 171 and 369 Hz.
- Targets never influence what is measured, and being above or below one isn't shown as good or bad, as plates are above it for most of the work.
- Where to hold and tap is from Jansson's "Acoustics for violin and guitar makers", chapter 5, figures 5.17 to 5.19 (https://www.speech.kth.se/music/acviguit4/part5.pdf). The diagram is simplified: it is symmetrical, without the f-holes and bass bar, which move the lines a little.

## Finding the frequency

- It finds the tap first, and then only measures the ringing after it. In a simulation that was within a few tenths of a Hz, while reading the strongest frequency from a live spectrum was often 1 Hz off, and up to 18 Hz in a noisy room.
- `RINGING_SECONDS` can't be much longer. Browsers give at most 32768 samples at a time (about 0.7 seconds), which also have to hold the quiet before the tap and some spare time in case the page is busy.
- `MIN_PEAK_DECIBELS` (13): at 10, a knock without a ring was measured as a mode in about 1 of 10 cases, because of random peaks in the noise that was left. Well held modes were 15 to 22. A peak that the user chose needs less, as it is usually chosen because it's weaker than another one.
- `MIN_FADE_DECIBELS` ignores hum, e.g. of power lines at 120 Hz, which is in the range of modes 1 and 2.
- `measureSpectrum()` averages every 8 samples into one first. Without that, the live graph took nearly half of a processor core on a Mac. Sounds near a multiple of 6000 Hz then show up slightly at low frequencies, but over 20 decibels weaker.
- The result is the median of the taps, so that one bad tap doesn't matter.
- Taps around the time of a click or touch are ignored, as those can be heard too.
- **All of this has only been tested with computer-made taps so far.** The thresholds have to be checked with recordings of real plates, on a phone.

## The graph

- It only shows the range of the current mode and 20 Hz on both sides, so that the peaks are as wide as possible. The large graph (the button in its corner) is for comparing their heights.
- It's live until there is a tap, and then stops at that tap until the next one, like the max peak view of other apps. "Show live sound" makes it live again.
- A sound without a clear mode doesn't stop it, and only gives a message. Otherwise every voice or door in a workshop would.
- The live graph and the taps are measured differently. The live sound is faded in and out, and a tap only out, as it's loudest at the start. So the peaks of a tap are sharper.
- `LIVE_SPECTRUM_SECONDS` (0.5): with 0.35, mode 1 was 8.9 Hz wide instead of 6.7 (10 decibels below its top), and with 0.65 the graph reacted too slowly. Modes 2 and 5 hardly change, as they fade too quickly.
- The height is the real strength in decibels, and isn't adapted to the sound, or silence would show large peaks. `GRAPH_MIN_DECIBELS` and `GRAPH_MAX_DECIBELS` are chosen by eye, and may need changing after testing with real plates.

## Installable app (PWA)

- It works the same as in Violin Tuner. The service worker is network first, so new pushes reach people straight away, with no version numbers to update. Saved copies are only used offline.
- images/icon.svg is the source of the icon: the front plate with the nodal lines of mode 2 and where to hold and tap it, in the style of the sister apps' icons. The lines are solid, unlike in the page's diagram, as dashes look like dots at the size of a home screen. The PNGs (512, 192 and, for iPhones and iPads, 180 pixels) are rendered from it with macOS Quick Look (`qlmanage -t -s <size>`). Re-render them if it changes. Keep the drawing within the central safe circle, as some systems crop icons to a circle.
- iPhones and iPads don't offer to install the app. Users have to choose Share, then "Add to Home Screen".

## Look of the page

- The plates are the tabs, as every plate has its own results and targets. The mode buttons also show the results, so no separate summary is needed.
- The colors, header and settings are those of the sister apps, mostly from Violin Tuner.
- Measurements are only kept until the page is closed. Saving them is planned as its own feature.
