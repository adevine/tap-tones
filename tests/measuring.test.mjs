// TODO: commented out until later steps of rebuilding the app (see Status in CLAUDE.md): the tests called "microphone
// problems" and "keeping the screen on" until step 2, and the others until step 3

// // Measuring the modes: listening for taps, the results, removing taps, and choosing another peak

// import { test } from 'node:test';
// import { openBrowser, sleep } from './helpers.mjs';

// const isNear = (actual, expected) => Math.abs(actual - expected) < 0.6;

// // The place in the graph of a frequency
// const graphPosition = (page, frequency) => page.run(frequency => {
//     const canvas = document.getElementById('graph');
//     canvas.scrollIntoView({ block: 'center' });
//     const { left, top } = canvas.getBoundingClientRect();
//     return { x: left + graphX(frequency), y: top + 60 };
// }, frequency);

// test('measuring all three modes', async t => {
//     const page = await openBrowser(t);
//     await page.openWith();
//     await page.checkEqual('there is no result at first', await page.text('#modeFrequency'), '- Hz');
//     await page.startListening();
//     await page.checkEqual('voice processing is off', await page.run(() => fakeSound.microphoneRequests),
//         [{ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }]);

//     for (let i = 1; i <= 5; i++) {
//         await page.playTap({ mode: 1, seed: i });
//     }
//     await page.check('mode 1', isNear(await page.shownFrequency(), 85), await page.text('#reading'));
//     await page.checkEqual('every tap counts once', (await page.shownTaps()).length, 5);
//     await page.check('after five taps it is done', /^Done: 5 taps within 0\.\d Hz\.$/.test(await page.text('#status')), await page.text('#status'));
//     await page.check('it is compared to the target', (await page.text('#readingDetails')).endsWith('5 Hz below target'), await page.text('#readingDetails'));

//     for (const [mode, frequency] of [[2, 156], [5, 348]]) {
//         await page.click(`.mode-btn[data-mode="${mode}"]`);
//         await sleep(400);
//         await page.playTap({ mode });
//         await page.check(`mode ${mode}`, isNear(await page.shownFrequency(), frequency), await page.text('#reading'));
//     }
//     await page.checkEqual('the ratio of modes 5 and 2', await page.text('#ratio'), 'Mode 5 is 2.23 times mode 2 (an octave is 2).');
//     await page.check('mode 1 still shows its result', (await page.text('.mode-btn[data-mode="1"]')).startsWith('Mode 185.'));

//     await page.click('.tab-btn[data-plate="back"]');
//     await page.checkEqual('the back plate has its own results', await page.text('#modeFrequency'), '- Hz');
//     await page.click('.tab-btn[data-plate="front"]');
//     await page.check('and the front plate keeps its own', isNear(await page.shownFrequency(), 348));

//     await page.click('#startBtn');
//     await page.checkEqual('the microphone is off after stopping', await page.run(() => [audioContext, microphoneStream]), [null, null]);
//     await page.checkEqual('there are no errors in the page', page.errors, []);
// });

// test('taps that don\'t count', async t => {
//     const page = await openBrowser(t);
//     await page.openWith({ mode: 5 });
//     await page.startListening();
//     await page.run(() => { lastClickTime = audioContext.currentTime + 0.2; });
//     await page.playTap();
//     await page.checkEqual('the sound of touching the screen', await page.shownTaps(), []);
//     await page.playTap({ plate: [], mode: 5 });
//     await page.checkEqual('a knock without a ring', [await page.shownTaps(), await page.text('#status')],
//         [[], 'Heard a sound, but no clear mode 5. Try moving your fingers a little.']);
//     await page.playTap({ secondsBefore: 0.15, secondsAfter: 0.2 }); // the end of this sound isn't a tap either
//     await page.playTap();
//     await page.check('the next good tap does count', isNear((await page.shownTaps()).at(-1), 348), await page.shownTaps());
// });

// test('removing taps', async t => {
//     const page = await openBrowser(t);
//     await page.openWith({ mode: 5 });
//     await page.startListening();
//     await page.playTap();
//     await page.playTap({ plate: [[5, 440]] });
//     await page.check('taps that differ a lot give a warning', (await page.text('#status')).startsWith('The taps differ a lot.'));
//     await page.click('.tap-btn:nth-child(2)');
//     await page.check('clicking a tap removes it', isNear(await page.shownFrequency(), 348) && (await page.shownTaps()).length === 1);
//     await page.checkEqual('the warning is gone', await page.text('#status'), 'Got it. Tap 4 more times.');
//     await page.click('#clearTapsBtn');
//     await page.checkEqual('all can be removed at once', [await page.shownTaps(), await page.text('#modeFrequency')], [[], '- Hz']);
// });

// test('choosing another peak', async t => {
//     const page = await openBrowser(t);
//     await page.openWith({ mode: 5 });
//     await page.startListening();
//     // held badly: mode 3, at 342 Hz, is louder than mode 5, at 426 Hz
//     const badTap = { plate: [[3, 342], [5, 426]], mode: 3, quieterModesVolume: 0.5 };
//     await page.playTap(badTap);
//     await page.check('the loudest peak is chosen at first', isNear(await page.shownFrequency(), 342), await page.shownFrequency());

//     await page.pressMouse(await graphPosition(page, 380));
//     await page.moveMouse(await graphPosition(page, 422), true);
//     await page.releaseMouse(await graphPosition(page, 422));
//     await page.check('dragging near another peak chooses that', isNear(await page.shownFrequency(), 426), await page.shownFrequency());
//     await sleep(500);
//     await page.playTap({ ...badTap, seed: 2 });
//     const taps = await page.shownTaps();
//     await page.check('the next taps use it too', taps.length === 2 && taps.every(tap => isNear(tap, 426)), taps);
//     await page.click('#graphHelp button');
//     await page.check('and back to automatic', isNear(await page.shownFrequency(), 342), await page.shownFrequency());
//     await page.checkEqual('there are no errors in the page', page.errors, []);
// });

// test('microphone problems', async t => {
//     const page = await openBrowser(t);
//     await page.openWith();
//     for (const [error, message] of [['NotAllowedError', 'Microphone access was blocked.'], ['NotFoundError', 'No microphone was found.']]) {
//         await page.run(error => { fakeSound.microphoneError = error; }, error);
//         await page.click('#startBtn');
//         await page.check(error, (await page.text('#status')).startsWith(message) && await page.text('#startBtn') === 'Start listening', await page.text('#status'));
//     }
//     await page.run(() => { fakeSound.microphoneError = null; startListening(); toggleListening(); });
//     await sleep(200);
//     await page.checkEqual('stopping before the browser answered', await page.run(() => [audioContext, microphoneStream, analyser]), [null, null, null]);
//     await page.checkEqual('there are no errors in the page', page.errors, []);
// });

// test('keeping the screen on', async t => {
//     const page = await openBrowser(t);
//     await page.openWith();
//     await page.click('#startBtn');
//     await page.waitFor(() => wakeLock !== null && !wakeLock.released);
//     await page.check('while listening', true);
//     await page.click('#startBtn');
//     await page.checkEqual('but not afterwards', await page.run(() => wakeLock), null);
// });
