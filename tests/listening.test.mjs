// Listening: turning the microphone on and off, and showing what it hears

import { test } from 'node:test';
import { openBrowser, sleep } from './helpers.mjs';

// The frequency that is strongest in the graph, or null if the graph is empty
const strongestShownFrequency = page => page.run(() =>
    liveSpectrum && SPECTRUM_MIN_HZ + liveSpectrum.indexOf(Math.max(...liveSpectrum)));
const volumeBarWidth = page => page.run(() => parseFloat(document.getElementById('volumeLevel').style.width));
// Whether there is something blue in the graph: the line of the spectrum
const isLineDrawn = page => page.run(() => {
    const canvas = document.getElementById('graph');
    const colors = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    return colors.some((red, i) => i % 4 === 0 && red < 60 && colors[i + 1] > 110 && colors[i + 1] < 150 && colors[i + 2] > 170 && colors[i + 3] > 200);
});

test('showing what the microphone hears', async t => {
    const page = await openBrowser(t);
    await page.openWith({ mode: 5 });
    await page.checkEqual('the microphone is only used after clicking the button', await page.run(() => fakeSound.microphoneRequests), []);
    await page.checkEqual('the graph is empty at first', await isLineDrawn(page), false);

    await page.startListening();
    await page.checkEqual('voice processing is off', await page.run(() => fakeSound.microphoneRequests),
        [{ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }]);
    await page.checkEqual('the volume bar is empty in silence', await volumeBarWidth(page), 0);

    await page.playTone(150, 0.01);
    await sleep(700);
    await page.checkEqual('the graph shows a tone', [await strongestShownFrequency(page), await isLineDrawn(page)], [150, true]);
    const quietWidth = await volumeBarWidth(page);
    await page.playTone(350, 0.1);
    await sleep(700);
    await page.checkEqual('and follows the sound', await strongestShownFrequency(page), 350);
    await page.check('the volume bar is wider for louder sounds', quietWidth > 20 && await volumeBarWidth(page) > quietWidth + 20, quietWidth);

    const position = await page.run(() => {
        const canvas = document.getElementById('graph');
        canvas.scrollIntoView({ block: 'center' });
        const { left, top } = canvas.getBoundingClientRect();
        return { x: left + frequencyToGraphX(canvas, shownFrequencyRange(), 350), y: top + 60 };
    });
    await page.moveMouse(position);
    await page.check('the mouse shows the frequency below it', Math.abs(await page.run(() => pointerFrequency) - 350) < 1);
    await page.moveMouse({ x: 5, y: 5 });
    await page.checkEqual('only while it\'s on the graph', await page.run(() => pointerFrequency), null);

    await page.click('#startBtn');
    await page.checkEqual('stopping turns off the microphone', await page.run(() => [audioContext, microphoneStream, analyser]), [null, null, null]);
    await page.checkEqual('and empties the graph and the volume bar, without taps', [await isLineDrawn(page), await volumeBarWidth(page)], [false, 0]);
    await page.startListening();
    await page.checkEqual('it can be started again', await strongestShownFrequency(page), 350);
    await page.checkEqual('there are no errors in the page', page.errors, []);
});

test('the frequencies in the graph', async t => {
    const page = await openBrowser(t);
    await page.openWith();
    const ranges = {};
    for (const mode of [1, 2, 5]) {
        await page.click(`.mode-btn[data-mode="${mode}"]`);
        ranges[mode] = await page.run(() => {
            const canvas = document.getElementById('graph');
            // the background halfway up the graph, just inside and outside the highlighted range
            const { minFrequency, maxFrequency } = FREQUENCY_RANGES_BY_MODE[mode];
            const isHighlighted = frequency => {
                const x = Math.round(frequencyToGraphX(canvas, shownFrequencyRange(), frequency) * devicePixelRatio);
                const [red, , , opacity] = canvas.getContext('2d').getImageData(x, canvas.height / 2, 1, 1).data;
                return opacity === 255 && red > 220;
            };
            return {
                shown: [graphXToFrequency(canvas, shownFrequencyRange(), GRAPH_LEFT_MARGIN), graphXToFrequency(canvas, shownFrequencyRange(), canvas.clientWidth)],
                highlighted: [minFrequency - 3, minFrequency + 3, maxFrequency - 3, maxFrequency + 3].map(isHighlighted),
                // a target outside of the graph wouldn't be visible
                hasTarget: targetFrequencies.front[mode] > minFrequency && targetFrequencies.front[mode] < maxFrequency
            };
        });
    }
    const expected = shown => ({ shown, highlighted: [false, true, true, false], hasTarget: true });
    await page.checkEqual('depend on the mode, with its range highlighted', ranges, { 1: expected([40, 220]), 2: expected([90, 380]), 5: expected([250, 620]) });
    await page.check('were all measured', await page.run(() => MODES.every(modeNumber =>
        FREQUENCY_RANGES_BY_MODE[modeNumber].minFrequency - GRAPH_EXTRA_HZ >= SPECTRUM_MIN_HZ
        && FREQUENCY_RANGES_BY_MODE[modeNumber].maxFrequency + GRAPH_EXTRA_HZ <= SPECTRUM_MAX_HZ)));
});

test('the decibels next to the graph', async t => {
    const page = await openBrowser(t);
    await page.openWith();
    // the numbers that are drawn to the left of the graph, from bottom to top
    const labels = () => page.run(() => {
        const drawn = [];
        const fillText = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function (text, x, ...rest) {
            if (this.textAlign === 'right' && x < GRAPH_LEFT_MARGIN) {
                drawn.push(text);
            }
            return fillText.call(this, text, x, ...rest);
        };
        drawAudioSpectrumGraph();
        CanvasRenderingContext2D.prototype.fillText = fillText;
        return drawn;
    });
    await page.setSize(393, 660);
    await page.checkEqual('are 20 apart on a phone', await labels(), [-80, -60, -40, -20]);
    await page.setSize(900, 900);
    await page.checkEqual('are 10 apart on a computer', await labels(), [-90, -80, -70, -60, -50, -40, -30, -20]);
    await page.click('#graphSizeBtn');
    await page.checkEqual('are 5 apart in the large graph', (await labels()).slice(0, 3), [-90, -85, -80]);
    await page.checkEqual('a strength is drawn at its number', await page.run(() => {
        const canvas = document.getElementById('graph');
        return [strengthToGraphY(canvas, -20), strengthToGraphY(canvas, -90)].map(Math.round);
    }), await page.run(() => [GRAPH_TOP_MARGIN, document.getElementById('graph').clientHeight - GRAPH_BOTTOM_MARGIN]));
});

test('the large graph', async t => {
    const page = await openBrowser(t);
    await page.openWith();
    const graphSize = () => page.run(() => {
        const { width, height, bottom } = document.getElementById('graph').getBoundingClientRect();
        return { width, height, bottom, isSharp: Math.abs(document.getElementById('graph').height - height * devicePixelRatio) <= 1 };
    });
    for (const [name, width, height, minHeight] of [['a computer', 1200, 800, 600], ['a phone', 393, 660, 450], ['a phone held sideways', 780, 340, 260]]) {
        await page.setSize(width, height);
        const smallSize = await graphSize();
        await page.click('#graphSizeBtn');
        const largeSize = await graphSize();
        await page.check(`fills the tab on ${name}`, largeSize.width > width - 30 && largeSize.height > minHeight && largeSize.bottom <= height
            && largeSize.isSharp && await page.run(() => document.documentElement.scrollHeight <= innerHeight), largeSize);
        await page.click('#graphSizeBtn');
        const newSize = await graphSize();
        await page.check(`and goes back on ${name}, still in view`, newSize.width === smallSize.width && newSize.height === smallSize.height
            && newSize.bottom <= height + 1, newSize);
    }
    await page.setSize(900, 900);
    await page.click('#graphSizeBtn');
    await page.click('.mode-btn[data-mode="5"]');
    await page.checkEqual('the mode can still be changed', await page.run(() => [mode, isGraphLarge]), [5, true]);
    await page.pressKey('Escape');
    await page.checkEqual('Esc closes it', [await page.run(() => isGraphLarge), await page.isShown('header')], [false, true]);
    await page.checkEqual('there are no errors in the page', page.errors, []);
});

test('microphone problems', async t => {
    const page = await openBrowser(t);
    await page.openWith();
    for (const [error, message] of [['NotAllowedError', 'Microphone access was blocked.'], ['NotFoundError', 'No microphone was found.'], ['AbortError', 'The microphone could not be started (Refused).']]) {
        await page.run(error => { fakeSound.microphoneError = error; }, error);
        await page.click('#startBtn');
        await page.check(error, (await page.text('#status')).startsWith(message) && await page.text('#startBtn') === 'Start listening', await page.text('#status'));
    }
    const microphoneState = () => page.run(() => [isListening, audioContext, microphoneStream, analyser]);
    await page.run(() => { fakeSound.microphoneError = null; startListening(); toggleListening(); });
    await sleep(200);
    await page.checkEqual('stopping before the browser answered', await microphoneState(), [false, null, null, null]);
    await page.run(() => { startListening(); toggleListening(); toggleListening(); });
    await page.waitFor(() => liveSpectrum !== null);
    await page.checkEqual('and then starting again', await page.text('#startBtn'), 'Stop listening');
    await page.click('#startBtn');
    await page.checkEqual('leaves nothing on after stopping', await microphoneState(), [false, null, null, null]);
    await page.run(() => { Object.defineProperty(navigator, 'mediaDevices', { value: undefined }); });
    await page.click('#startBtn');
    await page.check('a page opened over http', (await page.text('#status')).startsWith('This browser can\'t use the microphone here.'));
    await page.checkEqual('there are no errors in the page', page.errors, []);
});

test('keeping the screen on', async t => {
    const page = await openBrowser(t);
    await page.openWith();
    await page.click('#startBtn');
    await page.waitFor(() => wakeLock !== null && !wakeLock.released);
    await page.check('while listening', true);
    await page.click('#startBtn');
    await page.checkEqual('but not afterwards', await page.run(() => wakeLock), null);
});
