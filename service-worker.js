// The service worker: lets the page be installed as an app, and keeps copies of its files so that it also works offline once it
// has been opened online. Registered by index.html.
//
// It is "network first": whenever the network is available, every file is fetched fresh (checking with the server even if the
// browser has a recent copy), and a copy is saved. The saved copies are only used when the network can't be reached. So a new
// version of the site reaches people as soon as it is pushed, with no version numbers to update here, and the offline copy is
// simply whatever was last fetched.

// The name of the saved copies (the "cache"). Caches are shared with the other apps on www.alexdevine.com, so the name must be
// this app's own.
const CACHE_NAME = 'tapTones';

// The files saved straight away when the service worker is installed, so the app works offline even if it was only opened once.
// Add any new files the page needs here.
const FILES = [
    './',
    'index.html',
    'microphone.js',
    'spectrum-analysis.js',
    'spectrum-graph.js',
    'tap-analysis.js',
    'mode-measurement.js',
    'manifest.webmanifest',
    'images/icon-192.png',
    'images/icon-512.png',
    'images/apple-touch-icon.png'
];

// When first installed (or when this file changes): save copies of all the files, and start working straight away
self.addEventListener('install', event => {
    event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(FILES)));
    self.skipWaiting();
});

// Take charge of any pages that are already open, without waiting for them to be reloaded
self.addEventListener('activate', event => {
    event.waitUntil(self.clients.claim());
});

// Every request the page makes for one of the app's own files: fetch it fresh and save a copy, or use the saved copy when offline
self.addEventListener('fetch', event => {
    const request = event.request;
    if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) {
        return; // let the browser handle anything else as normal
    }
    event.respondWith(fetchAndSaveCopy(request).catch(() => findSavedCopy(request)));
});

async function fetchAndSaveCopy(request) {
    // "no-cache" checks with the server even if the browser has a recent copy of the file. The URL is used rather than the
    // request itself, as a page request can't be copied with different options.
    const response = await fetch(request.url, { cache: 'no-cache' });
    if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
    }
    return response;
}

// Ignores anything after a "?" in the address. If there is no copy, the page gets an error, like without a service worker.
async function findSavedCopy(request) {
    const cache = await caches.open(CACHE_NAME);
    return await cache.match(request, { ignoreSearch: true }) ?? Response.error();
}
