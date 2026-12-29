// Looking at the taps in the graph, and correcting the result: removing taps, and choosing another peak

import { test } from 'node:test';
import { openBrowser, sleep } from './helpers.mjs';

const isNear = (actual, expected) => Math.abs(actual - expected) < 0.6;

// The place in the graph of a frequency
const graphPosition = (page, frequency) => page.run(frequency => {
    const canvas = document.getElementById('graph');
    canvas.scrollIntoView({ block: 'center' });
    const { left, top } = canvas.getBoundingClientRect();
    return { x: left + frequencyToGraphX(canvas, shownFrequencyRange(), frequency), y: top + 60 };
}, frequency);

test('the graph stops at each tap', async t => {
    const page = await openBrowser(t);
    await page.openWith({ mode: 5 });
    await page.startListening();
    const graphState = () => page.run(() => [isGraphLive(), document.getElementById('liveGraphBtn') !== null]);
    await page.checkEqual('it\'s live before the first tap', await graphState(), [true, false]);
    await page.playTap({ plate: [], mode: 5 });
    await page.checkEqual('an unclear sound doesn\'t stop it', await graphState(), [true, false]);
    await page.playTap();
    await page.checkEqual('a tap does', await graphState(), [false, true]);

    // everything that is drawn, as text
    const picture = () => page.run(() => document.getElementById('graph').toDataURL());
    const pictureOfTap = await picture();
    await sleep(500);
    await page.checkEqual('and it stays the same afterwards', await picture() === pictureOfTap, true);
    await page.playTap({ seed: 2 });
    await page.checkEqual('until the next tap', [await picture() === pictureOfTap, (await page.shownTaps()).length], [false, 2]);
    await page.click('#liveGraphBtn');
    await page.checkEqual('it can be made live again', await graphState(), [true, false]);
    await sleep(500);
    await page.playTap({ seed: 3 });
    await page.checkEqual('until the next tap too', await graphState(), [false, true]);

    await page.click('.mode-btn[data-mode="2"]');
    await page.checkEqual('it\'s live for a mode without taps', await graphState(), [true, false]);
    await page.click('.mode-btn[data-mode="5"]');
    await page.checkEqual('and shows the last tap of a mode that has some', await graphState(), [false, true]);
    await page.click('#clearTapsBtn');
    await page.checkEqual('and is live after removing them', await graphState(), [true, false]);
    await page.checkEqual('there are no errors in the page', page.errors, []);
});

test('removing taps', async t => {
    const page = await openBrowser(t);
    await page.openWith({ mode: 5 });
    await page.startListening();
    await page.playTap();
    await page.playTap({ plate: [[5, 440]] });
    await page.check('taps that differ a lot give a warning', (await page.text('#status')).startsWith('The taps differ a lot.'));
    await page.click('.tap-btn:nth-child(2)');
    await page.check('clicking a tap removes it', isNear(await page.shownFrequency(), 348) && (await page.shownTaps()).length === 1);
    await page.checkEqual('the warning is gone', await page.text('#status'), 'Got it. Tap 4 more times.');
    await page.click('#clearTapsBtn');
    await page.checkEqual('all can be removed at once', [await page.shownTaps(), await page.text('#modeFrequency')], [[], '- Hz']);
});

test('choosing another peak', async t => {
    const page = await openBrowser(t);
    await page.openWith({ mode: 5 });
    await page.startListening();
    // held badly: mode 3, at 342 Hz, is louder than mode 5, at 426 Hz
    const badTap = { plate: [[3, 342], [5, 426]], mode: 3, quieterModesVolume: 0.5 };
    await page.playTap(badTap);
    await page.check('the loudest peak is chosen at first', isNear(await page.shownFrequency(), 342), await page.shownFrequency());

    await page.pressMouse(await graphPosition(page, 380));
    await page.moveMouse(await graphPosition(page, 422), true);
    await page.releaseMouse(await graphPosition(page, 422));
    await page.check('dragging near another peak chooses that', isNear(await page.shownFrequency(), 426), await page.shownFrequency());
    await sleep(500);
    await page.playTap({ ...badTap, seed: 2 });
    const taps = await page.shownTaps();
    await page.check('the next taps use it too', taps.length === 2 && taps.every(tap => isNear(tap, 426)), taps);
    await page.click('#automaticPeakBtn');
    await page.check('and back to automatic', isNear(await page.shownFrequency(), 342), await page.shownFrequency());
    await page.checkEqual('there are no errors in the page', page.errors, []);
});

test('choosing a peak before the first tap', async t => {
    const page = await openBrowser(t);
    await page.openWith({ mode: 5 });
    await page.startListening();
    await page.pressMouse(await graphPosition(page, 420));
    await page.releaseMouse(await graphPosition(page, 420));
    await sleep(500);
    await page.playTap({ plate: [[3, 342], [5, 426]], mode: 3, quieterModesVolume: 0.5 });
    await page.check('the first tap already uses it', isNear(await page.shownFrequency(), 426), await page.text('#reading'));
});
