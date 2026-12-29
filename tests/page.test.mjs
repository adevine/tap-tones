// The settings, what the page remembers, how to hold and tap, and whether everything fits on every screen size

import { test } from 'node:test';
import { openBrowser } from './helpers.mjs';

const modeButton = (page, mode) => page.text(`.mode-btn[data-mode="${mode}"]`);

test('the targets', async t => {
    const page = await openBrowser(t);
    await page.openWith();
    await page.checkEqual('the front plate has targets at first', [await modeButton(page, 1), await modeButton(page, 2), await modeButton(page, 5)],
        ['Mode 1-target 90', 'Mode 2-target 150', 'Mode 5-target 350']);
    await page.click('#settingsBtn');
    await page.choose('[data-target="front-5"]', '362.5');
    await page.choose('[data-target="front-2"]', '');
    await page.choose('[data-target="back-5"]', '370');
    await page.choose('[data-target="back-1"]', '5');
    await page.checkEqual('one that can\'t be right is ignored', await page.run(() => document.querySelector('[data-target="back-1"]').value), '');
    await page.click('#closeSettingsBtn');
    await page.checkEqual('the dialog is closed', await page.isShown('#settingsDialog'), false);
    const expected = ['Mode 2-no target', 'Mode 5-target 362.5'];
    await page.checkEqual('they can be changed and left out', [await modeButton(page, 2), await modeButton(page, 5)], expected);

    await page.click('.mode-btn[data-mode="2"]');
    await page.reload();
    await page.checkEqual('they are remembered', [await modeButton(page, 2), await modeButton(page, 5)], expected);
    await page.checkEqual('so is the mode', await page.run(() => mode), 2);
    await page.click('.tab-btn[data-plate="back"]');
    await page.reload();
    await page.checkEqual('so is the plate', await modeButton(page, 5), 'Mode 5-target 370');
    await page.checkEqual('every saved name starts with tapTones', await page.run(() => Object.keys(localStorage).filter(name => !name.startsWith('tapTones.'))), []);
    await page.openWith({ mode: 'x', plate: 7, targetFrequencies: null });
    await page.checkEqual('nonsense in the saved data is ignored', [await modeButton(page, 5), page.errors], ['Mode 5-target 350', []]);
});

test('how to hold and tap', async t => {
    const page = await openBrowser(t);
    await page.openWith();
    const problems = await page.run(() => {
        const problems = [];
        const outline = document.querySelector('.outline');
        for (const plateName in PLATES) {
            for (const modeNumber of MODES) {
                selectPlate(plateName);
                selectMode(modeNumber);
                const lines = document.getElementById('nodalLines');
                const { holdAt, tapAt } = PLATES[plateName].technique[modeNumber];
                const distanceToLines = ([x, y]) => {
                    let nearest = Infinity;
                    for (let i = 0; i <= 1000; i++) {
                        const point = lines.getPointAtLength(lines.getTotalLength() * i / 1000);
                        nearest = Math.min(nearest, Math.hypot(point.x - x, point.y - y));
                    }
                    return nearest;
                };
                const name = `${plateName} ${modeNumber}`;
                if (distanceToLines(holdAt) > 10) problems.push(`${name}: not held on a nodal line`);
                if (distanceToLines(tapAt) < 18) problems.push(`${name}: tapped on a nodal line`);
                if (![holdAt, tapAt].every(([x, y]) => outline.isPointInFill(new DOMPoint(x, y)))) problems.push(`${name}: outside the plate`);
            }
        }
        return problems;
    });
    await page.checkEqual('every mode is held on a nodal line, and tapped away from them', problems, []);
});

test('the ? button', async t => {
    const page = await openBrowser(t);
    await page.openWith();
    const states = [await page.isShown('#instructions')];
    await page.click('#helpBtn');
    states.push(await page.isShown('#instructions'));
    await page.click('#helpBtn');
    states.push(await page.isShown('#instructions'));
    await page.checkEqual('shows and hides the instructions', states, [false, true, false]);
});

test('the page fits on every screen size', async t => {
    const page = await openBrowser(t);
    await page.openWith();
    const problems = [];
    for (const width of [320, 360, 393, 430, 501, 768, 1400]) {
        await page.setSize(width, 800);
        const problem = await page.run(() => {
            const card = document.getElementById('card').getBoundingClientRect();
            const sticksOut = [...document.querySelectorAll('#card :is(button, svg, canvas, p)')]
                .filter(element => element.checkVisibility())
                .find(element => element.getBoundingClientRect().right > card.right || element.getBoundingClientRect().left < card.left);
            if (sticksOut) return `${sticksOut.id || sticksOut.className} sticks out of the card`;
            return document.documentElement.scrollWidth > innerWidth ? 'wider than the screen' : null;
        });
        if (problem) {
            problems.push(`${width}: ${problem}`);
        }
    }
    await page.checkEqual('nothing sticks out', problems, []);

    await page.setSize(393, 660); // about what an iPhone 16 has left between the browser's own bars
    const graphBottom = await page.run(() => document.getElementById('graph').getBoundingClientRect().bottom);
    await page.check('on a phone, everything down to the graph fits without scrolling', graphBottom <= 660, graphBottom);
});
