# Tests

These tests open Tap Tones in a hidden copy of Chrome, and click, type and navigate the app like a user would. They need [Node](https://nodejs.org) 22 or later and Chrome, and nothing has to be installed with npm.

## Running them

Run these from the main folder of the repo.

All tests, which takes about 25 seconds:

    node --test

One file:

    node --test tests/measuring.test.mjs

Only the tests with a certain name (the names in `test("...")`):

    node --test --test-name-pattern="removing taps"

Run them again whenever a file changes:

    node --test --watch

If Chrome isn't found, set the `CHROME_PATH` environment variable to where it is.

## What's tested

| File | What it covers |
| --- | --- |
| spectrum-analysis.test.mjs | Measuring the volume and the spectrum of tones. Doesn't need Chrome |
| listening.test.mjs | Turning the microphone on and off, the live graph, its frequencies for each mode and its decibels, the large graph, the volume bar, microphone problems, and keeping the screen on |
| tap-analysis.test.mjs | Finding taps and the frequency of each mode, on a thick and a finished plate, also when tapped softly or in a noisy room, and ignoring other sounds. Doesn't need Chrome |
| mode-measurement.test.mjs | Combining several taps into one result, and choosing another peak. Doesn't need Chrome |
| measuring.test.mjs | Listening for taps on the page, the results, and sounds that don't count |
| correcting.test.mjs | Stopping the graph at each tap, removing taps, and choosing another peak in the graph |
| page.test.mjs | The targets, what the page remembers, where to hold and tap, the ? button, and whether the page fits on every screen size |
| app.test.mjs | Installing the page as an app, and using it offline |
| safari.test.mjs | Measuring taps in Safari's engine. Needs a Mac with Apple's command line tools, and is skipped otherwise |

The other files are shared code (helpers.mjs), the computer-made taps (plate-sounds.mjs), and a small program that opens the page in Safari's engine (safari-page.swift).

## Good to know

- The tests make no sound and don't use your microphone. The page gets a fake microphone, which hears the taps that the tests play.
- The taps are computer-made, from published measurements of a real plate. They can't show how well the app works with real plates, rooms and phones, so try those by hand.
- They use their own empty browser profile, so they never touch your settings.
- This folder is listed in _config.yml, so it isn't published to the website.
