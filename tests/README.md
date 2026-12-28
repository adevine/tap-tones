# Tests

These tests open Tap Tones in a hidden copy of Chrome, and click, type and navigate the app like a user would. They need [Node](https://nodejs.org) 22 or later and Chrome, and nothing has to be installed with npm.

## Running them

Run these from the main folder of the repo.

All tests:

    node --test

One file:

    node --test tests/future-test-file-name.test.mjs

Only the tests with a certain name (the names in `test("...")`):

    node --test --test-name-pattern="some test name"

Run them again whenever a file changes:

    node --test --watch

If Chrome isn't found, set the `CHROME_PATH` environment variable to where it is.

## What's tested

TODO

## Good to know

TODO