// Finding taps and their mode (tap-analysis.js), without a browser

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';
import { REPO_FOLDER } from './helpers.mjs';
import { FINISHED_PLATE, makeRandom, makeTap, THICK_PLATE } from './plate-sounds.mjs';

// these are plain scripts rather than modules, so run them like <script> tags would
const script = vm.createContext({});
for (const fileName of ['spectrum-analysis.js', 'tap-analysis.js']) {
    vm.runInContext(fs.readFileSync(path.join(REPO_FOLDER, fileName), 'utf8'), script);
}

// the same as FREQUENCY_RANGES_BY_MODE in index.html
const FREQUENCY_RANGES = {
    1: { minFrequency: 60, maxFrequency: 200 },
    2: { minFrequency: 110, maxFrequency: 360 },
    5: { minFrequency: 270, maxFrequency: 600 }
};

// The frequency found in a sound with one tap, or a text if there isn't exactly one tap in it
function findMode(samples, mode, sampleRate = 48000) {
    const taps = script.findTapPositions(samples, sampleRate);
    if (taps.length !== 1) {
        return `${taps.length} taps`;
    }
    const ringing = script.cutOutRinging(samples, sampleRate, taps[0]);
    return script.findModeFrequency(ringing, sampleRate, script.measureRingingSpectrum(ringing, sampleRate), FREQUENCY_RANGES[mode]);
}

// Checks that every mode of both plates is measured to within half a Hz
function checkEveryMode(options, seeds = [1, 2]) {
    const problems = [];
    for (const plate of [FINISHED_PLATE, THICK_PLATE]) {
        for (const [mode, frequency] of plate.filter(([mode]) => mode in FREQUENCY_RANGES)) {
            for (const seed of seeds) {
                const found = findMode(makeTap({ plate, mode, seed: seed * 7919, ...options }), mode, options.sampleRate);
                if (!(Math.abs(found - frequency) < 0.5)) {
                    problems.push(`mode ${mode} of ${frequency} Hz: ${found}`);
                }
            }
        }
    }
    assert.deepEqual(problems, []);
}

test('a normal tap', () => checkEveryMode({}, [1, 2, 3, 4]));
test('other modes ringing half as loud', () => checkEveryMode({ quieterModesVolume: 0.5 }));
test('a very soft tap', () => checkEveryMode({ volume: 0.005, noise: 0.0003 }));
test('a noisy room', () => checkEveryMode({ noise: 0.02 }));
test('a humming machine, at 120 Hz', () => checkEveryMode({ hum: 0.02 }));
test('a microphone with 44100 samples per second', () => checkEveryMode({ sampleRate: 44100 }));

// A sound that starts after 0.15 seconds of near silence. sampleAt gives the sample for a time in seconds.
function makeSound(sampleAt) {
    const random = makeRandom(5);
    return Float32Array.from({ length: 0.75 * 48000 }, (_, i) => {
        const time = i / 48000 - 0.15;
        return 0.0005 * random() + (time < 0 ? 0 : sampleAt(time, random));
    });
}

test('sounds that are not a plate', async t => {
    const voice = makeSound(time => [1, 2, 3, 4, 5, 6].reduce((sum, harmonic) =>
        sum + 0.05 / harmonic * Math.sin(2 * Math.PI * 130 * harmonic * time), 0));
    const thud = makeSound((time, random) => 0.3 * Math.exp(-time / 0.02) * random());
    for (const mode of [1, 2, 5]) {
        await t.test(`a voice isn't mode ${mode}`, () => assert.equal(findMode(voice, mode), null));
        await t.test(`a thud isn't mode ${mode}`, () => assert.equal(findMode(thud, mode), null));
        // only the noise of the room is left after these, which has small random peaks
        await t.test(`knocks without a ring aren't mode ${mode}`, () => {
            const found = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(seed => findMode(makeTap({ plate: [], seed: seed * 7919 }), mode));
            assert.deepEqual(found, found.map(() => null));
        });
    }
    await t.test('steady noise isn\'t a tap', () => {
        const random = makeRandom(3);
        assert.equal(findMode(Float32Array.from({ length: 36000 }, () => 0.05 * random()), 5), '0 taps');
    });
});

test('several taps', async t => {
    const tap = makeTap({ secondsBefore: 0.2, secondsAfter: 0.2 });
    const taps = script.findTapPositions(Float32Array.from([...tap, ...tap]), 48000);
    await t.test('are all found, at the right time', () =>
        assert.ok(taps.length === 2 && Math.abs(taps[0] / 48000 - 0.2) < 0.011 && Math.abs(taps[1] / 48000 - 0.6) < 0.011, `${taps}`));
    await t.test('the ringing stops at the next one', () =>
        assert.equal(script.cutOutRinging(new Float32Array(48000), 48000, 4800, 9600).length, 4800 - 960));
});

test('finding a new tap in the latest sound', async t => {
    // a tap 0.2 seconds after the start of the samples, and what is heard of it some time later, at time 10 on the clock
    const findLater = (secondsAfter, previousTapTime = 0) =>
        script.findNewTap(makeTap({ secondsBefore: 0.2, secondsAfter }), 48000, 10, previousTapTime);
    await t.test('waits until it has finished ringing', () => assert.equal(findLater(0.4), null));
    const newTap = findLater(0.5);
    await t.test('gives its time and its ringing', () =>
        assert.ok(Math.abs(newTap.time - 9.5) < 0.011 && newTap.ringing.length === 0.45 * 48000, `${newTap.time}, ${newTap.ringing.length}`));
    await t.test('doesn\'t find the same tap again', () => assert.equal(findLater(0.5, newTap.time), null));
});
