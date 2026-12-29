// Installing the page as an app (manifest.webmanifest), and using it offline (service-worker.js)

import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { openBrowser, REPO_FOLDER } from './helpers.mjs';

// Opens the page, and waits until its service worker has saved copies of the app's files
async function openInstalledPage(page, savedData = {}) {
    await page.openWith(savedData);
    await page.waitFor(() => navigator.serviceWorker.controller?.state === 'activated');
}

test('installing the page as an app', async t => {
    const page = await openBrowser(t);
    await openInstalledPage(page);
    await page.checkEqual('Chrome can install it', await page.installProblems(), []);

    const manifest = JSON.parse(fs.readFileSync(path.join(REPO_FOLDER, 'manifest.webmanifest')));
    const icons = [...manifest.icons, { src: 'images/apple-touch-icon.png', sizes: '180x180' }];
    const actualSizes = await page.run(icons => Promise.all(icons.map(async ({ src }) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        return `${image.naturalWidth}x${image.naturalHeight}`;
    })), icons);
    await page.checkEqual('the icons have the right sizes', actualSizes, icons.map(({ sizes }) => sizes));

    const appleTitle = await page.run(() => document.querySelector('meta[name=apple-mobile-web-app-title]').content);
    await page.checkEqual('the name is the same on iPhones', appleTitle, manifest.short_name);
    await page.checkEqual('there are no errors in the page', page.errors, []);
});

test('saved copies of the app\'s files', async t => {
    const page = await openBrowser(t);
    // caches are shared with the other apps
    await page.goTo('/blank');
    await page.run(() => caches.open('violinTuner'));
    await openInstalledPage(page);
    await page.checkEqual('are kept apart from those of other apps', await page.run(() => caches.keys()), ['violinTuner', 'tapTones']);

    const missingFiles = await page.run(async () => {
        const manifest = await (await fetch('manifest.webmanifest')).json();
        const addresses = [
            location.href,
            ...[...document.querySelectorAll('link[href], script[src], img[src]')].map(({ href, src }) => href ?? src),
            ...manifest.icons.map(({ src }) => new URL(src, location).href)
        ];
        const saved = (await (await caches.open('tapTones')).keys()).map(({ url }) => url);
        return addresses.filter(address => !saved.includes(address));
    });
    await page.checkEqual('include every file the page uses', missingFiles, []);
    const listedFiles = fs.readFileSync(path.join(REPO_FOLDER, 'service-worker.js'), 'utf8');
    const scripts = await page.run(() => [...document.querySelectorAll('script[src]')].map(script => script.getAttribute('src')));
    await page.checkEqual('and every script is in FILES, so it\'s there after opening the page once',
        scripts.filter(script => !listedFiles.includes(`'${script}'`)), []);

    // as if the page was changed on the server since the copy was saved
    await page.run(async () => (await caches.open('tapTones')).put(location.href, new Response('old version')));
    await page.reload();
    await page.checkEqual('aren\'t used when online', await page.text('h1'), 'Tap Tones');
    await page.waitFor(async () => (await (await (await caches.open('tapTones')).match(location.href)).text()).includes('<h1>Tap Tones</h1>'));
    await page.check('and are replaced by the newest page', true);
});

test('using the app offline', async t => {
    const page = await openBrowser(t);
    await openInstalledPage(page, { mode: 5 });
    await page.goOffline();
    await page.reload();
    await page.checkEqual('the page opens', await page.text('h1'), 'Tap Tones');
    await page.startListening();
    await page.playTap({ mode: 5 });
    await page.check('and measures a tap', Math.abs(await page.shownFrequency() - 348) < 0.6, await page.text('#reading'));
    await page.checkEqual('there are no errors in the page', page.errors, []);
});
