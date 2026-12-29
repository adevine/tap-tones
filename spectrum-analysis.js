// The sound analysis: measures how loud a sound is, and which frequencies are in it. It doesn't depend on the page or on the
// other scripts.
//
// Samples are numbers from -1 to 1 (see microphone.js), frequencies are in Hz, and strengths are in decibels.
//
// A spectrum is a list with the strength of every whole number of Hz, from SPECTRUM_MIN_HZ to SPECTRUM_MAX_HZ. So
// spectrum[0] is the strength of 40 Hz, spectrum[1] that of 41 Hz, and so on. Strengths are always negative, as 0 would be
// louder than a microphone can hear: every 20 decibels less is 10 times quieter.

// This covers the modes of a violin plate, from mode 1 of a finished plate to mode 5 of a thick one
const SPECTRUM_MIN_HZ = 40;
const SPECTRUM_MAX_HZ = 640;

// A microphone gives far more samples per second than are needed for such low frequencies. So every group of this many
// samples is averaged into one first, which makes measuring the spectrum about 8 times faster, and saves a phone's battery.
const SAMPLES_PER_GROUP = 8;

// How loud the samples are altogether, from 0 to 1. This is their root mean square, the usual average for sound, as a plain
// average would be about 0: samples are negative as often as positive.
function measureVolume(samples) {
    const sumOfSquares = samples.reduce((sum, sample) => sum + sample * sample, 0);
    return Math.sqrt(sumOfSquares / samples.length);
}

// Which frequencies are in the samples, as a spectrum (see the top of this file). The samples should be faded first, e.g.
// with fadeInAndOut() or fadeOut(). With more samples, frequencies that are close together can be told apart better.
function measureSpectrum(fadedSamples, sampleRate) {
    const averagedSamples = averageGroupsOfSamples(fadedSamples, SAMPLES_PER_GROUP);
    const spectrum = [];
    for (let frequency = SPECTRUM_MIN_HZ; frequency <= SPECTRUM_MAX_HZ; frequency++) {
        spectrum.push(measureStrengthOfFrequency(averagedSamples, sampleRate / SAMPLES_PER_GROUP, frequency));
    }
    return spectrum;
}

// A shorter list of samples, with the average of every group of groupSize samples
function averageGroupsOfSamples(samples, groupSize) {
    return Float64Array.from({ length: Math.floor(samples.length / groupSize) }, (_, group) => {
        let sum = 0;
        for (let i = 0; i < groupSize; i++) {
            sum += samples[group * groupSize + i];
        }
        return sum / groupSize;
    });
}

// How strong one frequency is in the samples, in decibels.
//
// This is the Goertzel algorithm. Think of a swing that can only swing at this one frequency, and gets a small push from
// every sample. If the frequency is in the sound, the pushes come at the right moments and the swing goes higher and higher.
// If it isn't, they work against each other. How far it swings in the end is how strong the frequency is.
//
// The usual way to get a spectrum, a (fast) Fourier transform, gives the same result for all frequencies at once. But those
// would be further apart than 1 Hz, and nearly all of them far above the ones we need.
function measureStrengthOfFrequency(samples, sampleRate, frequency) {
    const swingFactor = 2 * Math.cos(2 * Math.PI * frequency / sampleRate);
    let previous = 0;
    let beforePrevious = 0;
    for (let i = 0; i < samples.length; i++) {
        const current = samples[i] + swingFactor * previous - beforePrevious;
        beforePrevious = previous;
        previous = current;
    }
    const power = previous * previous + beforePrevious * beforePrevious - swingFactor * previous * beforePrevious;
    // divided by the number of samples (squared, like the power), as more pushes would otherwise mean a stronger result. The
    // tiny number is for complete silence, as the logarithm of 0 doesn't exist.
    return 10 * Math.log10(power / (samples.length * samples.length) + 1e-20);
}

// A copy of the samples that starts and ends in silence, and is loudest in the middle. A piece cut out of a longer sound
// starts and ends suddenly, and measureSpectrum() would see those jumps as frequencies that aren't really there.
function fadeInAndOut(samples) {
    return Float64Array.from(samples, (sample, i) => sample * Math.sin(Math.PI * i / samples.length) ** 2);
}

// The same, but it only ends in silence. This is for a sound that starts suddenly by itself, like a tap.
function fadeOut(samples) {
    return Float64Array.from(samples, (sample, i) => sample * (0.5 + 0.5 * Math.cos(Math.PI * i / samples.length)));
}
