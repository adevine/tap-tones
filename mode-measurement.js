// The measurement of one mode of one plate: combines several taps into one result, and lets the user correct it. It uses
// tap-analysis.js, but doesn't depend on the page, which has one measurement for every mode of every plate.
//
// A measurement is { taps, chosenFrequency }:
//   taps             the taps so far, oldest first. Each is { spectrum, automaticFrequency }: which frequencies were in its
//                    ringing, and the frequency of the mode that was found in it (or null, if only the user could find it).
//   chosenFrequency  where the mode is according to the user, or null to find it automatically

// How many taps are kept. After that, the oldest is dropped.
const MAX_TAPS = 8;

// Once the user has chosen a peak, this far below and above it still counts as the same peak, as a fraction of its frequency
const CHOSEN_PEAK_MARGIN = 0.05;

function createEmptyMeasurement() {
    return { taps: [], chosenFrequency: null };
}

// Measures the ringing after a tap, and adds it to the measurement. Returns false, and adds nothing, if there is no clear mode in
// it. frequencyRange is where to look for the mode.
function addTapToMeasurement(measurement, ringing, sampleRate, frequencyRange) {
    const { taps, chosenFrequency } = measurement;
    const spectrum = measureRingingSpectrum(ringing, sampleRate);
    const automaticFrequency = findModeFrequency(ringing, sampleRate, spectrum, frequencyRange);
    // if the user chose a peak, the tap only counts if it has that peak
    const isClear = chosenFrequency === null ? automaticFrequency !== null
        : findModeFrequency(ringing, sampleRate, spectrum, findChosenPeakRange(chosenFrequency), MIN_CHOSEN_PEAK_DECIBELS) !== null;
    if (!isClear) {
        return false;
    }
    taps.push({ spectrum, automaticFrequency });
    if (taps.length > MAX_TAPS) {
        taps.shift();
    }
    return true;
}

// The result of a measurement: { frequency, spread, tapCount }. The frequency is the median of the taps, so that one bad tap
// hardly changes it. The spread is how far apart the lowest and highest are. Returns null if there are no taps yet.
function calculateMeasurementResult({ taps, chosenFrequency }) {
    const frequencies = taps.map(tap => findFrequencyOfTap(tap, chosenFrequency)).filter(frequency => frequency !== null);
    if (frequencies.length === 0) {
        return null;
    }
    return {
        frequency: calculateMedian(frequencies),
        spread: Math.max(...frequencies) - Math.min(...frequencies),
        tapCount: frequencies.length
    };
}

// The frequency of the mode in one tap of a measurement, or null if the tap doesn't have the peak that the user chose
function findFrequencyOfTap(tap, chosenFrequency) {
    return chosenFrequency === null ? tap.automaticFrequency : findStrongestPeak(tap.spectrum, findChosenPeakRange(chosenFrequency));
}

// The frequencies that count as the peak that the user chose
function findChosenPeakRange(chosenFrequency) {
    return {
        minFrequency: chosenFrequency * (1 - CHOSEN_PEAK_MARGIN),
        maxFrequency: chosenFrequency * (1 + CHOSEN_PEAK_MARGIN)
    };
}

// For when the user points at a frequency: chooses the strongest peak of the last tap that is at most maxDistance Hz away from
// it. If there is no such peak, nothing changes. If there are no taps yet, the next taps are searched near this frequency.
function choosePeakOfMeasurement(measurement, frequency, maxDistance) {
    const lastTap = measurement.taps.at(-1);
    const nearestPeak = lastTap
        ? findStrongestPeak(lastTap.spectrum, { minFrequency: frequency - maxDistance, maxFrequency: frequency + maxDistance })
        : frequency;
    measurement.chosenFrequency = nearestPeak ?? measurement.chosenFrequency;
}

// Goes back to finding the mode automatically, without the taps where only the user could find it
function forgetChosenPeak(measurement) {
    measurement.chosenFrequency = null;
    measurement.taps = measurement.taps.filter(tap => tap.automaticFrequency !== null);
}
