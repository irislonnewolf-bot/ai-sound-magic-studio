const CACHE_NAME = 'ai-sound-magic-studio-v7';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/videos/01.mp4',
  './assets/videos/02.mp4',
  './assets/videos/03.mp4',
  './assets/videos/04.mp4',
  './assets/videos/05.mp4',
  './assets/videos/06.mp4',
  './assets/videos/07.mp4',
  './assets/videos/08.mp4',
  './assets/videos/09.mp4',
  './assets/posters/01.jpg',
  './assets/posters/02.jpg',
  './assets/posters/03.jpg',
  './assets/posters/04.jpg',
  './assets/posters/05.jpg',
  './assets/posters/06.jpg',
  './assets/posters/07.jpg',
  './assets/posters/08.jpg',
  './assets/posters/09.jpg',
  './assets/bgm/happy.mp3',
  './assets/bgm/mystery.mp3',
  './assets/bgm/warm.mp3',
  './assets/bgm/funny.mp3',
  './assets/bgm/tense.mp3',
  './assets/bgm/magic.mp3',
  './assets/sfx/rain.mp3',
  './assets/sfx/step.mp3',
  './assets/sfx/crack.mp3',
  './assets/sfx/thunder.mp3',
  './assets/sfx/magic.mp3',
  './assets/sfx/cheer.mp3',
  './assets/sfx/boing.mp3',
  './assets/sfx/wind.mp3',
  './assets/voices/bv_happy.mp3',
  './assets/voices/bv_mystery.mp3',
  './assets/voices/bv_warm.mp3'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // 逐个缓存，单个素材缺失不影响整体离线包安装
      await Promise.allSettled(
        PRECACHE_ASSETS.map(async (url) => {
          try {
            const resp = await fetch(url, { cache: 'no-cache' });
            if (resp && resp.ok) await cache.put(url, resp);
          } catch (_) {}
        })
      );
      await self.skipWaiting();
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(async (keys) => {
      const oldCaches = keys.filter(k => k.startsWith('ai-sound-magic-studio-v') && k !== CACHE_NAME);
      await Promise.all(oldCaches.map(k => caches.delete(k)));
      await self.clients.claim();
      const clients = await self.clients.matchAll({ includeUncontrolled: true });
      clients.forEach((c) => c.postMessage({ type: 'SW_CACHE_READY' }));
    })
  );
});

// 兼容 iPad Safari 对离线视频/音频的 HTTP Range 请求
async function buildRangeResponse(request, fullResponse) {
  const rangeHeader = request.headers.get('range');
  if (!rangeHeader) return fullResponse;

  const buf = await fullResponse.arrayBuffer();
  const total = buf.byteLength;
  const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
  if (!match) return fullResponse;

  const start = Number(match[1]);
  const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
  if (start >= total || start > end) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${total}` }
    });
  }

  const chunk = buf.slice(start, end + 1);
  const headers = new Headers(fullResponse.headers);
  headers.set('Content-Range', `bytes ${start}-${end}/${total}`);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Content-Length', String(chunk.byteLength));

  return new Response(chunk, {
    status: 206,
    statusText: 'Partial Content',
    headers
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 页面导航优先走网络（方便获取更新），断网自动回退缓存
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp && resp.ok) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((c) => c.put('./index.html', copy));
          }
          return resp;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // 静态素材（视频/封面/BGM/音效/台词）优先走本地离线缓存
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      if (cached) {
        return req.headers.get('range') ? buildRangeResponse(req, cached) : cached;
      }
      const networkResp = await fetch(req);
      if (networkResp && networkResp.ok && networkResp.status === 200) {
        cache.put(req, networkResp.clone());
      }
      return networkResp;
    })
  );
});
