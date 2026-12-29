// The graph: draws a spectrum on a canvas, with the frequency from left to right, and its strength from bottom to top. It uses
// SPECTRUM_MIN_HZ and SPECTRUM_MAX_HZ of spectrum-analysis.js, but doesn't depend on the page.
//
// Positions are in pixels from the top left corner of the canvas. A frequency range is { minFrequency, maxFrequency }, in Hz.

// The strengths at the bottom and top of the graph, in decibels. Room noise is near the bottom, and a loud tap close to the
// microphone near the top.
const GRAPH_MIN_DECIBELS = -90;
const GRAPH_MAX_DECIBELS = -20;

// The room around the graph, in pixels: above it for the label of the result or the target, below it for the frequencies, and to the left of
// it for the decibels
const GRAPH_TOP_MARGIN = 22;
const GRAPH_BOTTOM_MARGIN = 18;
const GRAPH_LEFT_MARGIN = 28;

// How far apart the numbers next to the graph can be, in Hz and in decibels. The first step that leaves enough pixels between
// them is used, so a larger graph has more numbers.
const FREQUENCY_LABEL_STEPS = [10, 20, 50, 100];
const DECIBEL_LABEL_STEPS = [5, 10, 20];
const MIN_FREQUENCY_LABEL_DISTANCE = 34;
const MIN_DECIBEL_LABEL_DISTANCE = 18;

const GRAPH_FONT = '12px "Helvetica Neue", sans-serif';

// Draws the whole graph again.
//   shownRange        the frequency range from the left to the right side of the graph. It must be inside that of the spectrum,
//                     so from SPECTRUM_MIN_HZ to SPECTRUM_MAX_HZ.
//   highlightedRange  the frequency range with a light blue background
// Each of these can be null to leave it out:
//   spectrum          the line of the graph
//   targetFrequency   marked with a dashed green line
//   resultFrequency   marked with a red line and its number of Hz
//   pointerFrequency  the frequency that the mouse points at, marked with a gray line and its number of Hz
// And this can be an empty list:
//   earlierSpectrums  gray lines behind the line of the graph
function drawSpectrumGraph(canvas, options) {
    const { shownRange, highlightedRange, spectrum, targetFrequency, resultFrequency, pointerFrequency, earlierSpectrums } = options;
    // draw with as many pixels as the screen really has, so that it's sharp on phones too
    canvas.width = canvas.clientWidth * devicePixelRatio;
    canvas.height = canvas.clientHeight * devicePixelRatio;
    const drawing = canvas.getContext('2d');
    drawing.scale(devicePixelRatio, devicePixelRatio);
    drawing.font = GRAPH_FONT;

    drawHighlightedRange(drawing, shownRange, highlightedRange);
    drawDecibelScale(drawing);
    drawFrequencyScale(drawing, shownRange);
    if (targetFrequency !== null && isInFrequencyRange(targetFrequency, shownRange)) {
        drawFrequencyMarker(drawing, shownRange, targetFrequency, '#2e7d32', [4, 4]);
    }
    earlierSpectrums.forEach(earlierSpectrum => drawSpectrumLine(drawing, shownRange, earlierSpectrum, '#b4c2cb', 1));
    if (spectrum !== null) {
        drawSpectrumLine(drawing, shownRange, spectrum, '#2980b9', 2);
    }
    if (resultFrequency !== null) {
        drawFrequencyMarker(drawing, shownRange, resultFrequency, '#c0392b');
        drawLabelAboveGraph(drawing, shownRange, resultFrequency, resultFrequency.toFixed(1) + ' Hz');
    } else if (targetFrequency !== null && isInFrequencyRange(targetFrequency, shownRange)) {
        // only without a result, as the two labels would often overlap
        drawLabelAboveGraph(drawing, shownRange, targetFrequency, 'target');
    }
    if (pointerFrequency !== null && isInFrequencyRange(pointerFrequency, shownRange)) {
        drawFrequencyMarker(drawing, shownRange, pointerFrequency, '#999', [2, 3]);
        const x = frequencyToGraphX(canvas, shownRange, pointerFrequency);
        const isNearRightSide = x > canvas.clientWidth - 60;
        drawing.fillStyle = '#333';
        drawing.textAlign = isNearRightSide ? 'right' : 'left';
        drawing.fillText(Math.round(pointerFrequency) + ' Hz', x + (isNearRightSide ? -5 : 5), GRAPH_TOP_MARGIN + 12);
    }
}

function drawHighlightedRange(drawing, shownRange, highlightedRange) {
    const left = frequencyToGraphX(drawing.canvas, shownRange, highlightedRange.minFrequency);
    const right = frequencyToGraphX(drawing.canvas, shownRange, highlightedRange.maxFrequency);
    const bottom = drawing.canvas.clientHeight - GRAPH_BOTTOM_MARGIN;
    drawing.fillStyle = '#e6f2fb';
    drawing.fillRect(left, GRAPH_TOP_MARGIN, right - left, bottom - GRAPH_TOP_MARGIN);
}

// Numbers to the left of the graph, and light horizontal lines, for the strength in decibels
function drawDecibelScale(drawing) {
    const { clientWidth, clientHeight } = drawing.canvas;
    const pixelsPerDecibel = (clientHeight - GRAPH_TOP_MARGIN - GRAPH_BOTTOM_MARGIN) / (GRAPH_MAX_DECIBELS - GRAPH_MIN_DECIBELS);
    const labelStep = findLabelStep(DECIBEL_LABEL_STEPS, pixelsPerDecibel, MIN_DECIBEL_LABEL_DISTANCE);

    drawing.textAlign = 'right';
    for (let decibels = Math.ceil(GRAPH_MIN_DECIBELS / labelStep) * labelStep; decibels <= GRAPH_MAX_DECIBELS; decibels += labelStep) {
        const y = strengthToGraphY(drawing.canvas, decibels);
        drawing.fillStyle = '#d9dfe3';
        drawing.fillRect(GRAPH_LEFT_MARGIN, y - 0.5, clientWidth - GRAPH_LEFT_MARGIN, 1);
        drawing.fillStyle = '#666';
        drawing.fillText(decibels, GRAPH_LEFT_MARGIN - 5, y + 4);
    }
    drawing.textAlign = 'left';
    drawing.fillText('dB', 0, 10);
}

// The first of the possible steps between two numbers that leaves at least minDistance pixels between them
function findLabelStep(possibleSteps, pixelsPerUnit, minDistance) {
    return possibleSteps.find(step => step * pixelsPerUnit >= minDistance) ?? possibleSteps.at(-1);
}

// The line at the bottom of the graph, and numbers and light vertical lines for the frequencies
function drawFrequencyScale(drawing, shownRange) {
    const { minFrequency, maxFrequency } = shownRange;
    const { clientWidth, clientHeight } = drawing.canvas;
    const pixelsPerHz = (clientWidth - GRAPH_LEFT_MARGIN) / (maxFrequency - minFrequency);
    const labelStep = findLabelStep(FREQUENCY_LABEL_STEPS, pixelsPerHz, MIN_FREQUENCY_LABEL_DISTANCE);
    const labelY = clientHeight - 4;

    drawing.fillStyle = '#666';
    drawing.textAlign = 'left';
    drawing.fillText('Hz', 0, labelY);
    drawing.textAlign = 'center';
    for (let frequency = Math.ceil(minFrequency / labelStep) * labelStep; frequency <= maxFrequency; frequency += labelStep) {
        const x = frequencyToGraphX(drawing.canvas, shownRange, frequency);
        drawFrequencyMarker(drawing, shownRange, frequency, '#d9dfe3');
        // no number where it would be cut off on the right
        if (x < clientWidth - 11) {
            drawing.fillText(frequency, x, labelY);
        }
    }
    drawing.fillStyle = '#ccc';
    drawing.fillRect(GRAPH_LEFT_MARGIN, clientHeight - GRAPH_BOTTOM_MARGIN, clientWidth - GRAPH_LEFT_MARGIN, 1);
}

// A vertical line at a frequency. dashes is the length of the dashes and of the gaps between them, or empty for none.
function drawFrequencyMarker(drawing, shownRange, frequency, color, dashes = []) {
    const x = frequencyToGraphX(drawing.canvas, shownRange, frequency);
    drawing.beginPath();
    drawing.moveTo(x, GRAPH_TOP_MARGIN);
    drawing.lineTo(x, drawing.canvas.clientHeight - GRAPH_BOTTOM_MARGIN);
    drawing.strokeStyle = color;
    drawing.lineWidth = 1.5;
    drawing.setLineDash(dashes);
    drawing.stroke();
    drawing.setLineDash([]);
}

function drawLabelAboveGraph(drawing, shownRange, frequency, text) {
    drawing.fillStyle = '#333';
    drawing.textAlign = 'center';
    drawing.fillText(text, frequencyToGraphX(drawing.canvas, shownRange, frequency), GRAPH_TOP_MARGIN - 7);
}

function drawSpectrumLine(drawing, shownRange, spectrum, color, lineWidth) {
    drawing.beginPath();
    for (let frequency = shownRange.minFrequency; frequency <= shownRange.maxFrequency; frequency++) {
        const strength = spectrum[frequency - SPECTRUM_MIN_HZ];
        drawing.lineTo(frequencyToGraphX(drawing.canvas, shownRange, frequency), strengthToGraphY(drawing.canvas, strength));
    }
    drawing.strokeStyle = color;
    drawing.lineWidth = lineWidth;
    drawing.lineJoin = 'round';
    drawing.stroke();
}

// ── Converting between the sound and positions in the graph ──────────────────

function frequencyToGraphX(canvas, { minFrequency, maxFrequency }, frequency) {
    const fraction = (frequency - minFrequency) / (maxFrequency - minFrequency);
    return GRAPH_LEFT_MARGIN + fraction * (canvas.clientWidth - GRAPH_LEFT_MARGIN);
}

function graphXToFrequency(canvas, { minFrequency, maxFrequency }, x) {
    const fraction = (x - GRAPH_LEFT_MARGIN) / (canvas.clientWidth - GRAPH_LEFT_MARGIN);
    return minFrequency + fraction * (maxFrequency - minFrequency);
}

function isInFrequencyRange(frequency, { minFrequency, maxFrequency }) {
    return frequency >= minFrequency && frequency <= maxFrequency;
}

// Anything too weak or too strong for the graph is drawn at its bottom or top
function strengthToGraphY(canvas, strength) {
    const fraction = (strength - GRAPH_MIN_DECIBELS) / (GRAPH_MAX_DECIBELS - GRAPH_MIN_DECIBELS);
    const bottom = canvas.clientHeight - GRAPH_BOTTOM_MARGIN;
    return bottom - Math.min(1, Math.max(0, fraction)) * (bottom - GRAPH_TOP_MARGIN);
}
