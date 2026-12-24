/* Alien Pressure service worker (шаблон; vite.config.ts підставляє назву кешу й список файлів). */
const CACHE = 'ap-0.104.0-e437289';
const FILES = ["./","./assets/index-B8VCFR0J.js","./icons/apple-180.png","./icons/icon-192.png","./icons/icon-512.png","./icons/maskable-512.png","./manifest.webmanifest","./models/Character_Enemy.glb","./models/Character_Soldier.glb","./models/cover/Container_Small.fbx","./models/cover/Crate.fbx","./models/cover/Tree_1.fbx","./models/cover/Tree_2.fbx","./models/cover/Tree_3.fbx","./models/weapons.glb","./music/battle.mp3","./music/battle2.mp3","./music/boss.mp3","./music/calm.mp3","./sfx/boom1.ogg","./sfx/boom2.ogg","./sfx/boom_low.ogg","./sfx/crumble.ogg","./sfx/gun_magnum.ogg","./sfx/gun_pistol.ogg","./sfx/gun_rifle.ogg","./sfx/heavy_shot.ogg","./sfx/hit1.ogg","./sfx/hit2.ogg","./sfx/laser_pistol.ogg","./sfx/laser_rifle.ogg","./tex/asphalt.jpg","./tex/asphalt_n.jpg","./tex/brick.jpg","./tex/brick_n.jpg","./tex/concrete.jpg","./tex/concrete_n.jpg","./tex/crate.jpg","./tex/dirt.jpg","./tex/dirt_n.jpg","./tex/grass.jpg","./tex/grass_n.jpg","./tex/plaster.jpg","./tex/plaster_n.jpg","./tex/roof.jpg","./tex/roof_n.jpg","./tex/steel.jpg","./tex/steel_n.jpg","./tex/wood.jpg","./tex/wood_n.jpg"];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ap-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const url = new URL(r.url);
  // сторінка: спершу мережа (щоб завжди отримати свіжу версію), без мережі — з кешу
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(CACHE).then(c => c.put('./', cp)); return res; }).catch(() => caches.match('./')));
    return;
  }
  // шрифти Google: з кешу, оновлюючи у фоні
  if (url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com') {
    e.respondWith(caches.open(CACHE).then(c => c.match(r).then(hit => { const net = fetch(r).then(res => { if (res.ok || res.type === 'opaque') c.put(r, res.clone()); return res; }).catch(() => hit); return hit || net; })));
    return;
  }
  if (url.origin !== location.origin) return;
  // файли гри: з кешу (у них хеш у назві або вони змінюються лише з новою версією), інакше мережа
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(hit => hit || fetch(r)));
});
