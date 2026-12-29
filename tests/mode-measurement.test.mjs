// Combining taps into the result of a mode (mode-measurement.js), without a browser

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';
import { REPO_FOLDER } from './helpers.mjs';
import { makeTap } from './plate-sounds.mjs';

// these are plain scripts rather than modules, so run them like <script> tags would
const script = vm.createContext({});
for (const fileName of ['spectrum-analysis.js', 'tap-analysis.js', 'mode-measurement.js']) {
    vm.runInContext(fs.readFileSync(path.join(REPO_FOLDER, fileName), 'utf8'), script);
}

const MODE_5_RANGE = { minFrequency: 270, maxFrequency: 600 };

// Adds a tap on a plate with these modes: [mode, frequency]. Mode 3 rings loudest, and the others half as loud.
function addTap(measurement, plate) {
    const samples = makeTap({ plate, mode: 3, quieterModesVolume: 0.5 });
    const { ringing } = script.findNewTap(samples, 48000, 10, 0);
    return script.addTapToMeasurement(measurement, ringing, 48000, MODE_5_RANGE);
}
const resultOf = measurement => script.calculateMeasurementResult(measurement);
const isNear = (actual, expected) => Math.abs(actual - expected) < 0.6;

test('the result of several taps', async t => {
    const measurement = script.createEmptyMeasurement();
    assert.equal(resultOf(measurement), null);
    [350, 352, 500].forEach(frequency => addTap(measurement, [[3, frequency]]));
    const { frequency, spread, tapCount } = resultOf(measurement);
    await t.test('is their median, so an odd one hardly matters', () => assert.ok(isNear(frequency, 352), `${frequency}`));
    await t.test('has the distance between the lowest and highest', () => assert.ok(isNear(spread, 150) && tapCount === 3, `${spread}`));
    await t.test('a sound without a mode isn\'t added', () =>
        assert.deepEqual([addTap(measurement, []), measurement.taps.length], [false, 3]));
    await t.test('only the last 8 taps count', () => {
        for (let i = 0; i < 8; i++) {
            addTap(measurement, [[3, 400]]);
        }
        assert.ok(measurement.taps.length === 8 && isNear(resultOf(measurement).frequency, 400) && resultOf(measurement).spread < 0.1);
    });
});

test('choosing a peak', async t => {
    const measurement = script.createEmptyMeasurement();
    addTap(measurement, [[3, 342], [5, 426]]);
    await t.test('the strongest is used at first', () => assert.ok(isNear(resultOf(measurement).frequency, 342)));
    script.choosePeakOfMeasurement(measurement, 480, 5);
    await t.test('nothing changes where there is no peak', () => assert.ok(isNear(resultOf(measurement).frequency, 342)));
    script.choosePeakOfMeasurement(measurement, 420, 10);
    await t.test('the nearest one is used instead', () => assert.ok(isNear(resultOf(measurement).frequency, 426)));
    await t.test('later taps need to have that peak', () =>
        assert.deepEqual([addTap(measurement, [[3, 342], [5, 430]]), addTap(measurement, [[3, 342]])], [true, false]));
    script.forgetChosenPeak(measurement);
    await t.test('it can be found automatically again', () => assert.ok(isNear(resultOf(measurement).frequency, 342)));
});
