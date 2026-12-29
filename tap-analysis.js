// The sound analysis: finds taps on a plate in the sound from the microphone, and the frequencies the plate rings at.
// It stands alone, without depending on the page. How the page uses it:
//
//   1. findTaps() finds when the plate was tapped
//   2. getRingAfterTap() cuts out the ringing just after the tap
//   3. measureSpectrum() measures how strong each frequency is in it, which is also what the graph shows
//   4. findModeFrequency() finds the peak that is most likely the mode being tested
//
// Samples are numbers from -1 to 1, strengths are in decibels, and frequencies are in Hz.

// ── Settings ─────────────────────────────────────────────────────────────────

// the frequencies that are measured: every whole number of Hz from SPECTRUM_MIN_HZ to SPECTRUM_MAX_HZ
const SPECTRUM_MIN_HZ = 40;
const SPECTRUM_MAX_HZ = 640;

// To find taps, the sound is split into blocks of BLOCK_SECONDS. A tap is where a block is suddenly TAP_LOUDNESS_RATIO
// times louder than usual for the QUIET_BLOCKS blocks before it, and at least MIN_TAP_VOLUME (root mean square).
const BLOCK_SECONDS = 0.01;
const QUIET_BLOCKS = 8;
const TAP_LOUDNESS_RATIO = 4;
const MIN_TAP_VOLUME = 0.002;
// sudden sounds this close together are the same tap, e.g. a finger that bounced
const SAME_TAP_SECONDS = 0.1;

// The first moment of a tap is the knock of the finger itself, which contains every frequency, so it is skipped. After
// that the plate rings, but only briefly: mode 5 is gone after about 0.4 seconds.
const KNOCK_SECONDS = 0.02;
const RING_SECONDS = 0.45;
// with less than this, e.g. when the next tap came too soon, the frequency can't be measured well
const MIN_RING_SECONDS = 0.25;

// A mode is a clear peak: at least this much stronger than what is usual around it. In simulated taps, a well held mode was
// 15 to 22 decibels stronger, and random peaks in the noise of a quiet room almost never more than 13...
const MIN_PEAK_DECIBELS = 13;
// (less is enough for a peak that the user pointed out, as then we know where to look)
const MIN_CHOSEN_PEAK_DECIBELS = 6;
// ...which also fades away. The hum of a machine or the power lines doesn't. Even a plate that rings unusually long
// fades by more than this between the start and the end of RING_SECONDS.
const MIN_FADE_DECIBELS = 4;

// ── Finding taps ─────────────────────────────────────────────────────────────

// Finds every tap in the samples. Returns the position of the first sample of each.
function findTaps(samples, sampleRate) {
    const blockSize = Math.round(BLOCK_SECONDS * sampleRate);
    const volumes = [];
    for (let start = 0; start + blockSize <= samples.length; start += blockSize) {
        volumes.push(volumeOf(samples.subarray(start, start + blockSize)));
    }

    const tapPositions = [];
    let lastLoudPosition = -Infinity;
    for (let i = QUIET_BLOCKS; i < volumes.length; i++) {
        const usualVolume = medianOf(volumes.slice(i - QUIET_BLOCKS, i));
        if (volumes[i] < MIN_TAP_VOLUME || volumes[i] < TAP_LOUDNESS_RATIO * usualVolume) {
            continue;
        }
        const position = i * blockSize;
        if (position - lastLoudPosition > SAME_TAP_SECONDS * sampleRate) {
            tapPositions.push(position);
        }
        lastLoudPosition = position;
    }
    return tapPositions;
}

// The samples of the plate ringing after the tap at tapPosition, up to the next tap (if any). Note it can be shorter than
// MIN_RING_SECONDS.
function getRingAfterTap(samples, sampleRate, tapPosition, nextTapPosition = samples.length) {
    const start = tapPosition + Math.round(KNOCK_SECONDS * sampleRate);
    const end = Math.min(start + Math.round(RING_SECONDS * sampleRate), nextTapPosition);
    return samples.subarray(start, Math.max(start, end));
}

// ── Measuring frequencies ────────────────────────────────────────────────────

// The strength of every whole number of Hz from SPECTRUM_MIN_HZ to SPECTRUM_MAX_HZ, in decibels
function measureSpectrum(ringSamples, sampleRate) {
    // Fade the sound out towards the end, as a sudden end would add frequencies that aren't there. The start is kept at
    // full volume, as that's where the plate rings loudest.
    const average = ringSamples.reduce((sum, sample) => sum + sample, 0) / ringSamples.length;
    const fadedSamples = Float64Array.from(ringSamples, (sample, i) =>
        (sample - average) * (0.5 + 0.5 * Math.cos(Math.PI * i / ringSamples.length)));

    const spectrum = [];
    for (let frequency = SPECTRUM_MIN_HZ; frequency <= SPECTRUM_MAX_HZ; frequency++) {
        spectrum.push(measureStrength(fadedSamples, sampleRate, frequency));
    }
    return spectrum;
}

// How strong one frequency is in the samples, in decibels. This is the Goertzel algorithm: the same as one frequency of a
// Fourier transform. A full (fast) Fourier transform isn't needed, as we only want a small part of its frequencies, but
// closer together than it would give them.
function measureStrength(samples, sampleRate, frequency) {
    const factor = 2 * Math.cos(2 * Math.PI * frequency / sampleRate);
    let previous = 0;
    let beforePrevious = 0;
    for (let i = 0; i < samples.length; i++) {
        const current = samples[i] + factor * previous - beforePrevious;
        beforePrevious = previous;
        previous = current;
    }
    const power = previous * previous + beforePrevious * beforePrevious - factor * previous * beforePrevious;
    return 10 * Math.log10(power / (samples.length * samples.length) + 1e-20);
}

// Every peak in the spectrum, strongest first: { frequency, strength }. Peaks are measured more precisely than the whole
// Hz of the spectrum, by drawing a parabola through the highest point and the points on either side.
function findPeaks(spectrum) {
    const peaks = [];
    for (let i = 1; i < spectrum.length - 1; i++) {
        const [left, middle, right] = [spectrum[i - 1], spectrum[i], spectrum[i + 1]];
        if (middle > left && middle >= right) {
            const offset = (left - right) / (2 * (left - 2 * middle + right));
            peaks.push({ frequency: SPECTRUM_MIN_HZ + i + offset, strength: middle });
        }
    }
    return peaks.sort((a, b) => b.strength - a.strength);
}

// ── Finding the mode ─────────────────────────────────────────────────────────

// The frequency of the mode being tested: the strongest peak from minFrequency to maxFrequency that is clear, and that
// fades away like a ringing plate does. Returns null if there is none, e.g. for a voice or a door that closes.
function findModeFrequency(spectrum, ringSamples, sampleRate, minFrequency, maxFrequency, minPeakDecibels = MIN_PEAK_DECIBELS) {
    const modePeak = findPeaks(spectrum).find(peak =>
        peak.frequency >= minFrequency && peak.frequency <= maxFrequency
        && isClearPeak(spectrum, peak, minPeakDecibels) && isFading(ringSamples, sampleRate, peak.frequency));
    return modePeak ? modePeak.frequency : null;
}

// The frequency of the strongest peak from minFrequency to maxFrequency, clear or not. This is for when the user points
// out where the mode is. Returns null if there is none.
function findStrongestPeak(spectrum, minFrequency, maxFrequency) {
    const strongestPeak = findPeaks(spectrum).find(({ frequency }) => frequency >= minFrequency && frequency <= maxFrequency);
    return strongestPeak ? strongestPeak.frequency : null;
}

// Whether a peak sticks out from the frequencies around it, up to a quarter lower and higher
function isClearPeak(spectrum, peak, minPeakDecibels) {
    const start = Math.max(0, Math.round(peak.frequency * 0.75) - SPECTRUM_MIN_HZ);
    const end = Math.round(peak.frequency * 1.25) - SPECTRUM_MIN_HZ;
    return peak.strength - medianOf(spectrum.slice(start, end)) >= minPeakDecibels;
}

// Whether a frequency is weaker in the last part of the ringing than in the first
function isFading(ringSamples, sampleRate, frequency) {
    const partLength = Math.round(ringSamples.length * 0.45);
    const strengthOfPart = part => {
        const fadedPart = Float64Array.from(part, (sample, i) => sample * Math.sin(Math.PI * i / part.length) ** 2);
        return measureStrength(fadedPart, sampleRate, frequency);
    };
    const startStrength = strengthOfPart(ringSamples.subarray(0, partLength));
    const endStrength = strengthOfPart(ringSamples.subarray(ringSamples.length - partLength));
    return startStrength - endStrength >= MIN_FADE_DECIBELS;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

// The volume of the samples (root mean square)
function volumeOf(samples) {
    return Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
}

// The middle value of a list of numbers
function medianOf(numbers) {
    const sorted = [...numbers].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
