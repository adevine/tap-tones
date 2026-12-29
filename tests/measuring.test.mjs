// Measuring the modes: listening for taps, and the results

import { test } from 'node:test';
import { openBrowser, sleep } from './helpers.mjs';

const isNear = (actual, expected) => Math.abs(actual - expected) < 0.6;

test('measuring all three modes', async t => {
    const page = await openBrowser(t);
    await page.openWith();
    await page.checkEqual('there is no result at first', await page.text('#modeFrequency'), '- Hz');
    await page.startListening();

    for (let i = 1; i <= 5; i++) {
        await page.playTap({ mode: 1, seed: i });
    }
    await page.check('mode 1', isNear(await page.shownFrequency(), 85), await page.text('#reading'));
    await page.checkEqual('every tap counts once', (await page.shownTaps()).length, 5);
    await page.check('after five taps it is done', /^Done: 5 taps within 0\.\d Hz\.$/.test(await page.text('#status')), await page.text('#status'));
    await page.check('it is compared to the target', (await page.text('#readingDetails')).endsWith('5 Hz below target'), await page.text('#readingDetails'));

    for (const [mode, frequency] of [[2, 156], [5, 348]]) {
        await page.click(`.mode-btn[data-mode="${mode}"]`);
        await sleep(400);
        await page.playTap({ mode });
        await page.check(`mode ${mode}`, isNear(await page.shownFrequency(), frequency), await page.text('#reading'));
    }
    await page.checkEqual('the ratio of modes 5 and 2', await page.text('#ratio'), 'Mode 5 is 2.23 times mode 2 (an octave is 2).');
    await page.check('mode 1 still shows its result', (await page.text('.mode-btn[data-mode="1"]')).startsWith('Mode 185.'));

    await page.click('.tab-btn[data-plate="back"]');
    await page.checkEqual('the back plate has its own results', await page.text('#modeFrequency'), '- Hz');
    await page.click('.tab-btn[data-plate="front"]');
    await page.check('and the front plate keeps its own', isNear(await page.shownFrequency(), 348));

    await page.click('#startBtn');
    await page.check('the results stay after stopping', isNear(await page.shownFrequency(), 348));
    await page.checkEqual('there are no errors in the page', page.errors, []);
});

test('taps that don\'t count', async t => {
    const page = await openBrowser(t);
    await page.openWith({ mode: 5 });
    await page.startListening();
    await page.run(() => { lastClickTime = getMicrophoneTime() + 0.2; });
    await page.playTap();
    await page.checkEqual('the sound of touching the screen', await page.shownTaps(), []);
    await page.playTap({ plate: [], mode: 5 });
    await page.checkEqual('a knock without a ring', [await page.shownTaps(), await page.text('#status')],
        [[], 'Heard a sound, but no clear mode 5. Try moving your fingers a little.']);
    await page.playTap({ secondsBefore: 0.15, secondsAfter: 0.2 }); // the end of this sound isn't a tap either
    await page.playTap();
    await page.check('the next good tap does count', isNear((await page.shownTaps()).at(-1), 348), await page.shownTaps());
});
