// The sound analysis (spectrum-analysis.js), without a browser

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';
import { REPO_FOLDER } from './helpers.mjs';

// spectrum-analysis.js is a plain script rather than a module, so run it like a <script> tag would
const script = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(REPO_FOLDER, 'spectrum-analysis.js'), 'utf8'), script);

const LIVE_SPECTRUM_SECONDS = 0.5; // the same as in index.html
const FIRST_FREQUENCY = 40;         // SPECTRUM_MIN_HZ

// A sound with one or more tones: { frequency: volume }
const makeTones = (tones, sampleRate = 48000) =>
    Float32Array.from({ length: LIVE_SPECTRUM_SECONDS * sampleRate }, (_, i) => Object.entries(tones).reduce(
        (sum, [frequency, volume]) => sum + volume * Math.sin(2 * Math.PI * frequency * i / sampleRate), 0));

const measure = (samples, sampleRate = 48000) => script.measureSpectrum(script.fadeInAndOut(samples), sampleRate);
const strongestFrequency = spectrum => FIRST_FREQUENCY + spectrum.indexOf(Math.max(...spectrum));

test('one tone', async t => {
    for (const sampleRate of [44100, 48000]) {
        const frequencies = [60, 90, 150, 350, 600];
        await t.test(`is strongest at its own frequency, with ${sampleRate} samples per second`, () => assert.deepEqual(
            frequencies.map(frequency => strongestFrequency(measure(makeTones({ [frequency]: 0.1 }, sampleRate), sampleRate))), frequencies));
    }
    const spectrum = measure(makeTones({ 350: 0.1 }));
    await t.test('is much weaker elsewhere', () => assert.ok(spectrum[310] - spectrum[290] > 50 && spectrum[310] - spectrum[330] > 50));
    await t.test('is 20 decibels weaker when 10 times quieter', () =>
        assert.ok(Math.abs(spectrum[310] - measure(makeTones({ 350: 0.01 }))[310] - 20) < 0.1));
});

test('sounds too high for the spectrum hardly show up in it', () => {
    // these are the ones most likely to, as they are close to a multiple of the 6000 averaged samples per second
    const strengths = [5650, 11650, 6350].map(frequency => Math.max(...measure(makeTones({ [frequency]: 0.1 }))));
    const normalStrength = Math.max(...measure(makeTones({ 350: 0.1 })));
    assert.ok(strengths.every(strength => strength < normalStrength - 20), `${strengths}, normally ${normalStrength}`);
});

test('two tones both have a peak, as strong as they are loud', () => {
    const spectrum = measure(makeTones({ 150: 0.1, 350: 0.01 }));
    assert.ok(Math.abs(spectrum[110] - spectrum[310] - 20) < 0.2, `${spectrum[110]}, ${spectrum[310]}`);
});

test('silence has no strength or volume, but also no errors', () => {
    const silence = new Float32Array(16800);
    assert.ok(measure(silence).every(strength => strength === -200));
    assert.equal(script.measureVolume(silence), 0);
});

test('the volume of a tone is its root mean square', () =>
    assert.ok(Math.abs(script.measureVolume(makeTones({ 200: 0.1 })) - 0.1 / Math.SQRT2) < 0.0001));
