// Computer-made sounds of someone tapping a violin plate, for the tests. The frequencies are those Erik Jansson measured on
// one front plate while it was being thinned, and how long the modes ring is from his measurements of other plates. See
// chapter 5 of his "Acoustics for violin and guitar makers", figures 5.16 and 5.17.

// All the modes of the plate: [mode, frequency in Hz]
export const FINISHED_PLATE = [[1, 85], [2, 156], [3, 249], [4, 260], [5, 348]]; // 2.8 mm thick
export const THICK_PLATE = [[1, 125], [2, 238], [3, 342], [4, 367], [5, 426]];   // 4 to 5 mm thick

const QUALITY_FACTOR = 60; // how long the modes ring: about 0.4 seconds for mode 5, and 1.3 for mode 1

// Random numbers from -1 to 1 that are the same every time, so that a failing test always fails
export function makeRandom(seed) {
    return () => {
        seed = (seed * 48271) % 2147483647;
        return seed / 1073741823.5 - 1;
    };
}

// A tap on a plate that is held for one mode: that mode rings loudest, and the others are quieterModesVolume as loud.
// Returns a list of samples, starting with some silence before the tap.
export function makeTap({
    plate = FINISHED_PLATE, mode = 5, quieterModesVolume = 0.25, volume = 0.1, noise = 0.0005, hum = 0,
    secondsBefore = 0.15, secondsAfter = 0.6, sampleRate = 48000, seed = 1
} = {}) {
    const random = makeRandom(seed);
    const phases = plate.map(() => Math.PI * random());
    const tapPosition = Math.round(secondsBefore * sampleRate);
    return Float32Array.from({ length: tapPosition + Math.round(secondsAfter * sampleRate) }, (_, i) => {
        let sample = noise * random() + hum * Math.sin(2 * Math.PI * 120 * i / sampleRate);
        const time = (i - tapPosition) / sampleRate;
        if (time >= 0) {
            sample += volume * random() * Math.exp(-time / 0.002); // the knock of the finger
            plate.forEach(([plateMode, frequency], j) => {
                sample += volume * (plateMode === mode ? 1 : quieterModesVolume)
                    * Math.exp(-Math.PI * frequency / QUALITY_FACTOR * time) * Math.sin(2 * Math.PI * frequency * time + phases[j]);
            });
        }
        return sample;
    });
}
