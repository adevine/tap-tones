// TODO: commented out until step 3 of rebuilding the app (see Status in CLAUDE.md)

// // Checks the page in Safari's engine (WebKit), as that's what iPhones use, and its sound is the part most likely to differ
// // from Chrome. This only works on a Mac with Apple's command line tools (xcode-select --install), and is skipped otherwise.
// // It uses a fake microphone, as in helpers.mjs.

// import assert from 'node:assert/strict';
// import { execFile, spawnSync } from 'node:child_process';
// import fs from 'node:fs';
// import os from 'node:os';
// import path from 'node:path';
// import { test } from 'node:test';
// import { promisify } from 'node:util';
// import { startWebServer } from './helpers.mjs';

// const run = promisify(execFile); // unlike spawnSync, this lets the web server below keep working in the meantime

// const canRun = process.platform === 'darwin' && spawnSync('xcrun', ['--find', 'swiftc']).status === 0;

// test('Safari\'s engine', { skip: canRun ? false : 'needs a Mac with Apple\'s command line tools' }, async t => {
//     const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tap-tones-test-'));
//     t.after(() => fs.rmSync(folder, { recursive: true }));
//     const webServer = await startWebServer();
//     t.after(webServer.stop);

//     const program = path.join(folder, 'safari-page');
//     await run('xcrun', ['swiftc', '-o', program, path.join(import.meta.dirname, 'safari-page.swift')]);
//     const scriptFile = path.join(folder, 'script.js');
//     fs.writeFileSync(scriptFile, `return JSON.stringify(await (${testInPage})())`);
//     const { stdout } = await run(program, [webServer.url, scriptFile]);
//     const results = JSON.parse(stdout);

//     for (const [mode, expected] of [[1, 85], [2, 156], [5, 348]]) {
//         await t.test(`mode ${mode} is measured`, () =>
//             assert.ok(Math.abs(parseFloat(results.frequencies[mode]) - expected) < 0.6, JSON.stringify(results)));
//     }
//     await t.test('the graph is drawn', () => assert.equal(results.isGraphDrawn, true));
//     await t.test('the settings open', () => assert.equal(results.isDialogOpen, true));
//     await t.test('there are no errors in the page', () => assert.deepEqual(results.errors, []));
// });

// // Note this runs inside the page, not in Node
// async function testInPage() {
//     const errors = [];
//     addEventListener('error', ({ message }) => errors.push(message));
//     addEventListener('unhandledrejection', ({ reason }) => errors.push(String(reason)));
//     const sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

//     // WebKit slows down timers in a window that is never shown, so the page's own timer looks for taps too rarely here to
//     // find them all. So look for them from here instead, using messages, which aren't slowed down.
//     const { port1, port2 } = new MessageChannel();
//     port1.start();
//     const listenFor = async milliseconds => {
//         const end = performance.now() + milliseconds;
//         while (performance.now() < end) {
//             checkForTap();
//             await new Promise(resolve => {
//                 port1.addEventListener('message', resolve, { once: true });
//                 port2.postMessage('');
//             });
//         }
//     };

//     const { makeTap } = await import('/tests/plate-sounds.mjs');
//     const context = new AudioContext();
//     const microphone = context.createMediaStreamDestination();
//     Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async () => microphone.stream } });
//     await context.resume();
//     await startListening();
//     await sleep(1000);

//     const frequencies = {};
//     for (const mode of [1, 2, 5]) {
//         selectMode(mode);
//         const samples = makeTap({ mode, sampleRate: context.sampleRate });
//         const source = context.createBufferSource();
//         source.buffer = context.createBuffer(1, samples.length, context.sampleRate);
//         source.buffer.copyToChannel(samples, 0);
//         source.connect(microphone);
//         source.start();
//         await listenFor(1200);
//         frequencies[mode] = document.getElementById('modeFrequency').textContent;
//     }
//     const graph = document.getElementById('graph');
//     const isGraphDrawn = graph.getContext('2d').getImageData(0, 0, graph.width, graph.height).data.some(value => value !== 0);
//     stopListening();
//     openSettings();
//     return { frequencies, isGraphDrawn, isDialogOpen: document.getElementById('settingsDialog').open, errors };
// }
