// The tap analysis: finds taps on a plate in the sound from the microphone, and the frequency of the mode that rings after
// them. It uses spectrum-analysis.js, but doesn't depend on the page. How the page uses it:
//
//   1. findNewTap() finds a tap, and cuts out the ringing after it
//   2. measureRingingSpectrum() measures which frequencies are in that ringing
//   3. findModeFrequency() finds the peak in that spectrum that is most likely the mode being tested
//
// Samples, spectrums and decibels are explained in spectrum-analysis.js. A frequency range is { minFrequency, maxFrequency },
// in Hz.

// ── Settings ─────────────────────────────────────────────────────────────────

// To find taps, the sound is split into blocks of BLOCK_SECONDS. A tap is where a block is suddenly TAP_LOUDNESS_RATIO times
// louder than usual for the QUIET_BLOCKS blocks before it, and at least MIN_TAP_VOLUME (see measureVolume()).
const BLOCK_SECONDS = 0.01;
const QUIET_BLOCKS = 8;
const TAP_LOUDNESS_RATIO = 4;
const MIN_TAP_VOLUME = 0.002;
// Sudden sounds this close together are the same tap, e.g. a finger that bounced
const SAME_TAP_SECONDS = 0.1;

// The first moment of a tap is the knock of the finger itself, which contains every frequency, so it is skipped. After that
// the plate rings, but only briefly: mode 5 is gone after about 0.4 seconds.
const KNOCK_SECONDS = 0.02;
const RINGING_SECONDS = 0.45;
// With less than this, e.g. when the next tap came too soon, the frequency can't be measured well
const MIN_RINGING_SECONDS = 0.25;

// A mode is a clear peak: at least this much stronger than what is usual around it. In simulated taps, a well held mode was
// 15 to 22 decibels stronger, and random peaks in the noise of a quiet room almost never more than 13...
const MIN_PEAK_DECIBELS = 13;
// (less is enough for a peak that the user pointed out, as then we know where to look)
const MIN_CHOSEN_PEAK_DECIBELS = 6;
// ...which also fades away. The hum of a machine or the power lines doesn't. Even a plate that rings unusually long fades by
// more than this between the start and the end of RINGING_SECONDS.
const MIN_FADE_DECIBELS = 4;

// ── Finding taps ─────────────────────────────────────────────────────────────

// Finds the first tap after previousTapTime that has finished ringing. Returns null if there is none, or else
// { time, ringing }: when the tap was, and the samples of the plate ringing after it. If the next tap came too soon, ringing
// is shorter than MIN_RINGING_SECONDS.
//
// endTime is the time of the last sample. All times are in seconds, and must be from the same clock.
//
// The page calls this many times per second with the latest 0.7 seconds of sound. So the same tap is in the samples many
// times, and previousTapTime is how we know that we already had it.
function findNewTap(samples, sampleRate, endTime, previousTapTime) {
    const timeOfPosition = position => endTime - (samples.length - position) / sampleRate;
    const tapPositions = findTapPositions(samples, sampleRate);
    const newTap = tapPositions.findIndex(position => timeOfPosition(position) > previousTapTime + SAME_TAP_SECONDS);
    if (newTap === -1) {
        return null;
    }
    const time = timeOfPosition(tapPositions[newTap]);
    if (endTime - time < KNOCK_SECONDS + RINGING_SECONDS) {
        return null; // it's still ringing, so it will be found again the next time
    }
    return { time, ringing: cutOutRinging(samples, sampleRate, tapPositions[newTap], tapPositions[newTap + 1]) };
}

// Finds every tap in the samples. Returns the position of the first sample of each.
function findTapPositions(samples, sampleRate) {
    const blockSize = Math.round(BLOCK_SECONDS * sampleRate);
    const blockVolumes = [];
    for (let start = 0; start + blockSize <= samples.length; start += blockSize) {
        blockVolumes.push(measureVolume(samples.subarray(start, start + blockSize)));
    }

    const tapPositions = [];
    let lastLoudPosition = -Infinity;
    for (let block = QUIET_BLOCKS; block < blockVolumes.length; block++) {
        const usualVolume = calculateMedian(blockVolumes.slice(block - QUIET_BLOCKS, block));
        if (blockVolumes[block] < MIN_TAP_VOLUME || blockVolumes[block] < TAP_LOUDNESS_RATIO * usualVolume) {
            continue;
        }
        const position = block * blockSize;
        if (position - lastLoudPosition > SAME_TAP_SECONDS * sampleRate) {
            tapPositions.push(position);
        }
        lastLoudPosition = position;
    }
    return tapPositions;
}

// The samples of the plate ringing after the tap at tapPosition: after the knock, and up to the next tap, if any
function cutOutRinging(samples, sampleRate, tapPosition, nextTapPosition = samples.length) {
    const start = tapPosition + Math.round(KNOCK_SECONDS * sampleRate);
    const end = Math.min(start + Math.round(RINGING_SECONDS * sampleRate), nextTapPosition);
    return samples.subarray(start, Math.max(start, end));
}

// ── Finding the mode ─────────────────────────────────────────────────────────

// The spectrum of the ringing after a tap. It's only faded out, and not in, as the plate rings loudest at the start.
function measureRingingSpectrum(ringing, sampleRate) {
    return measureSpectrum(fadeOut(ringing), sampleRate);
}

// The frequency of the mode being tested: the strongest peak in the frequency range that is clear, and that fades away like a
// ringing plate does. Returns null if there is none, e.g. for a voice or a door that closes.
function findModeFrequency(ringing, sampleRate, spectrum, frequencyRange, minPeakDecibels = MIN_PEAK_DECIBELS) {
    const modePeak = findPeaks(spectrum, frequencyRange).find(peak =>
        isClearPeak(spectrum, peak, minPeakDecibels) && isFading(ringing, sampleRate, peak.frequency));
    return modePeak ? modePeak.frequency : null;
}

// The frequency of the strongest peak in the frequency range, clear or not. This is for when the user points out where the mode
// is. Returns null if there is no peak at all.
function findStrongestPeak(spectrum, frequencyRange) {
    const [strongestPeak] = findPeaks(spectrum, frequencyRange);
    return strongestPeak ? strongestPeak.frequency : null;
}

// Every peak of the spectrum in the frequency range, strongest first: { frequency, strength }.
//
// A spectrum only has whole numbers of Hz, but the real top of a peak is usually between two of them. It's found by drawing a
// parabola through the highest point and the points on either side, which gives the frequency to a fraction of a Hz.
function findPeaks(spectrum, { minFrequency, maxFrequency }) {
    const peaks = [];
    for (let i = 1; i < spectrum.length - 1; i++) {
        const [left, middle, right] = [spectrum[i - 1], spectrum[i], spectrum[i + 1]];
        if (middle > left && middle >= right) {
            const distanceToTop = (left - right) / (2 * (left - 2 * middle + right));
            peaks.push({ frequency: SPECTRUM_MIN_HZ + i + distanceToTop, strength: middle });
        }
    }
    return peaks
        .filter(({ frequency }) => frequency >= minFrequency && frequency <= maxFrequency)
        .sort((a, b) => b.strength - a.strength);
}

// Whether a peak sticks out from the frequencies around it, up to a quarter lower and higher
function isClearPeak(spectrum, peak, minPeakDecibels) {
    const start = Math.max(0, Math.round(peak.frequency * 0.75) - SPECTRUM_MIN_HZ);
    const end = Math.round(peak.frequency * 1.25) - SPECTRUM_MIN_HZ;
    return peak.strength - calculateMedian(spectrum.slice(start, end)) >= minPeakDecibels;
}

// Whether a frequency is weaker in the last part of the ringing than in the first
function isFading(ringing, sampleRate, frequency) {
    const partLength = Math.round(ringing.length * 0.45);
    const strengthInPart = part => measureStrengthOfFrequency(fadeInAndOut(part), sampleRate, frequency);
    const startStrength = strengthInPart(ringing.subarray(0, partLength));
    const endStrength = strengthInPart(ringing.subarray(ringing.length - partLength));
    return startStrength - endStrength >= MIN_FADE_DECIBELS;
}

// The middle value of a list of numbers. Unlike an average, a few odd values hardly change it.
function calculateMedian(numbers) {
    const sorted = [...numbers].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
