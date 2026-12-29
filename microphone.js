// The microphone: turning it on and off, and getting the sound it hears. It doesn't depend on the page or on the other
// scripts. How the page uses it:
//
//   1. startMicrophone() asks the user for permission, and turns it on
//   2. getLatestSamples() gives the last 0.7 seconds of sound, and can be called as often as needed
//   3. stopMicrophone() turns it off again
//
// Sound is a list of samples: numbers from -1 to 1 that say how far the air moved the microphone at that moment. There are
// usually 48000 (or 44100) of them per second, which is called the sample rate.

// The number of samples that getLatestSamples() gives. This is the most that browsers allow: about 0.7 seconds.
const SAMPLE_COUNT = 32768;
// With a higher sample rate than this, as some audio interfaces have, SAMPLE_COUNT would be too short a time
const MAX_SAMPLE_RATE = 48000;

// All of these are null while the microphone is off
let audioContext = null;     // the browser's sound system (Web Audio), which everything below is part of
let microphoneStream = null; // the sound from the microphone
let analyser = null;         // remembers the last SAMPLE_COUNT samples of microphoneStream for us
let latestSamples = null;    // the list that analyser copies its samples into, used again every time

// Turns on the microphone. Returns true once it's on, or false if stopMicrophone() was called while the browser was still
// asking for permission. If it can't be turned on, it throws the browser's error, e.g. one named NotAllowedError.
//
// This must be called directly when the user clicks something, as some browsers (like Safari on iPhones) don't allow sound
// otherwise.
async function startMicrophone() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        // old browsers, and pages that are opened over http instead of https
        throw new DOMException('The microphone is not available', 'NotSupportedError');
    }

    audioContext = new AudioContext();
    if (audioContext.sampleRate > MAX_SAMPLE_RATE) {
        audioContext.close();
        audioContext = new AudioContext({ sampleRate: MAX_SAMPLE_RATE });
    }

    // While the browser asks for permission, the user can click Stop, and even Start again. Then audioContext is no longer
    // the one we started with, and this call has nothing left to do.
    const startedContext = audioContext;
    let stream;
    try {
        // Echo cancellation, noise suppression and automatic volume are all turned off, as they are designed for voices,
        // and could filter out the taps or change how they fade
        stream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
        });
    } catch (error) {
        if (audioContext !== startedContext) {
            return false;
        }
        stopMicrophone();
        throw error;
    }
    if (audioContext !== startedContext) {
        stream.getTracks().forEach(track => track.stop());
        return false;
    }

    // The sound goes from the microphone to the analyser, and nowhere else, so it isn't played through the speakers
    microphoneStream = stream;
    analyser = audioContext.createAnalyser();
    analyser.fftSize = SAMPLE_COUNT;
    audioContext.createMediaStreamSource(microphoneStream).connect(analyser);
    latestSamples = new Float32Array(SAMPLE_COUNT);
    audioContext.resume();
    return true;
}

// Turns off the microphone. Does nothing if it's off already.
function stopMicrophone() {
    if (microphoneStream) {
        microphoneStream.getTracks().forEach(track => track.stop());
    }
    if (audioContext) {
        audioContext.close();
    }
    audioContext = null;
    microphoneStream = null;
    analyser = null;
    latestSamples = null;
}

// The last SAMPLE_COUNT samples that the microphone heard, from oldest to newest. Only call this while the microphone is
// on. The next call changes the same list, so copy it if it's needed for longer.
function getLatestSamples() {
    analyser.getFloatTimeDomainData(latestSamples);
    return latestSamples;
}

// Whether the microphone is on. It isn't yet while the browser is still asking for permission.
function isMicrophoneOn() {
    return analyser !== null;
}

// The time of the newest sample of getLatestSamples(), in seconds since the microphone was started. Only call this while the
// microphone is on.
function getMicrophoneTime() {
    return audioContext.currentTime;
}

// How many samples there are per second. Only call this while the microphone is on.
function getSampleRate() {
    return audioContext.sampleRate;
}
