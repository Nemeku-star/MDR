const CACHE_NAME = 'mydiary-shell-v3';
const MEDIA_CACHE = 'mydiary-private-media-v1';
const CFG_CACHE = 'mydiary-sync-cfg-v1';
const CFG_KEY = './__sync_cfg__';

const SHELL_FILES = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './stats.js',
  './archive.js',
  './editor.js',
  './themes.js',
  './themes_plus.js',
  './mobile.js',
  './sync.js',
  './manifest.json',
  './icon.svg'
];

const MIME_TYPES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  wav: 'audio/wav'
};

function getMimeType(pathname) {
  const clean = pathname.split('?')[0].toLowerCase();
  const ext = clean.includes('.') ? clean.split('.').pop() : '';
  return MIME_TYPES[ext] || 'application/octet-stream';
}

function base64ToBytes(b64) {
  const clean = (b64 || '').replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function readSyncCfg() {
  try {
    const cache = await caches.open(CFG_CACHE);
    const cfgUrl = new URL(CFG_KEY, self.registration.scope).href;
    const res = await cache.match(cfgUrl);
    if (res) return await res.json();
  } catch (e) {}
  return null;
}

async function fetchPrivateMedia(req, relPath) {
  const mediaCache = await caches.open(MEDIA_CACHE);
  const cacheKey = req.url.split('?')[0];

  // 1. Сначала проверяем локальный кэш телефона
  const cached = await mediaCache.match(cacheKey);
  if (cached) return cached;

  // 2. Пробуем обычный запрос (если часть иконок лежит в публичном репо)
  try {
    const publicRes = await fetch(req);
    if (publicRes && publicRes.ok) {
      mediaCache.put(cacheKey, publicRes.clone()).catch(() => {});
      return publicRes;
    }
  } catch (e) {}

  // 3. Скачиваем файл из приватного репозитория mydiary-data по токену
  const cfg = await readSyncCfg();
  if (!cfg || !cfg.owner || !cfg.repo || !cfg.token) {
    return new Response('Media not found', { status: 404 });
  }

  const encodedPath = relPath
    .split('/')
    .map((seg) => encodeURIComponent(decodeURIComponent(seg)))
    .join('/');

  const apiBase = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`;
  const headers = {
    'Accept': 'application/vnd.github+json',
    'Authorization': `Bearer ${cfg.token}`,
    'X-GitHub-Api-Version': '2022-11-28'
  };

  try {
    const metaRes = await fetch(`${apiBase}/contents/${encodedPath}`, { headers, cache: 'no-store' });
    if (!metaRes.ok) return new Response('Media not found', { status: metaRes.status });

    const meta = await metaRes.json();
    let b64 = meta.content || '';

    // Если файл больше 1 МБ, забираем через Git Blobs API
    if (!b64 && meta.sha) {
      const blobRes = await fetch(`${apiBase}/git/blobs/${meta.sha}`, { headers, cache: 'no-store' });
      if (!blobRes.ok) return new Response('Blob error', { status: blobRes.status });
      const blobData = await blobRes.json();
      b64 = blobData.content || '';
    }

    if (!b64) return new Response('Empty media', { status: 404 });

    const bytes = base64ToBytes(b64);
    const response = new Response(bytes, {
      status: 200,
      headers: {
        'Content-Type': getMimeType(relPath),
        'Cache-Control': 'public, max-age=31536000'
      }
    });

    mediaCache.put(cacheKey, response.clone()).catch(() => {});
    return response;
  } catch (e) {
    return new Response('Offline media error', { status: 503 });
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_FILES)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith('mydiary-shell-') && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const scopePath = new URL(self.registration.scope).pathname;
  if (url.pathname.startsWith(`${scopePath}media/`)) {
    const relPath = url.pathname.slice(scopePath.length);
    event.respondWith(fetchPrivateMedia(req, relPath));
    return;
  }

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});