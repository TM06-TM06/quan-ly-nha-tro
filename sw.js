// Service worker: lưu đệm để mở app khi mất mạng, báo bản mới — FR-SYS-08, NFR-05, NFR-13.
// Mỗi lần giao bản mới: tăng VERSION (trùng APP_VERSION trong js/config.js).
const VERSION = '1.8.0';
const CACHE = 'qlnt-' + VERSION;
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './icons/icon-192.png', './icons/icon-512.png',
  './js/app.js', './js/config.js',
  './js/core/firebase.js', './js/core/auth.js', './js/core/format.js', './js/core/audit.js', './js/core/ui.js', './js/core/perm.js',
  './js/core/data.js', './js/core/cccd.js', './js/core/qrscan.js', './js/vendor/jsQR.js', './js/core/form.js', './js/core/labels.js', './js/core/image.js',
  './js/modules/auth/login.js', './js/modules/auth/users.js', './js/modules/sys/home.js', './js/modules/cfg/settings.js',
  './js/modules/cfg/groups.js', './js/modules/cfg/rooms.js', './js/modules/cfg/roomtypes.js', './js/modules/cfg/prices.js',
  './js/modules/cfg/tariffs.js', './js/modules/con/room.js', './js/modules/con/newtenant.js',
  './js/modules/ten/tenants.js', './js/modules/ten/import.js', './js/core/xlsxread.js', './js/core/billing.js', './js/core/billdata.js', './js/core/payments.js', './js/core/roomstate.js', './js/core/contracts.js', './js/core/invfix.js', './js/modules/pay/debts.js', './js/modules/con/settle.js',
  './js/core/xlsxwrite.js', './js/modules/exp/expenses.js', './js/modules/rpt/reports.js', './js/modules/sys/audit.js', './js/modules/sys/backup.js',
  './js/modules/inv/meters.js', './js/modules/inv/invoices.js', './js/modules/inv/invoice.js', './js/modules/ten/tenantform.js', './js/modules/cfg/bank.js', './js/modules/cfg/general.js',
  './js/calc/round.js', './js/calc/meter.js', './js/calc/electric.js', './js/calc/water.js', './js/calc/rent.js',
  './js/calc/debt.js', './js/calc/invoice.js', './js/calc/settlement.js', './js/calc/evn.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('qlnt-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Thư viện Firebase trên CDN (đã ghim phiên bản): lưu đệm lần đầu, sau đó dùng bản đệm.
  if (url.hostname === 'www.gstatic.com') {
    e.respondWith(caches.open(CACHE).then(async c => (await c.match(req)) || fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; })));
    return;
  }
  if (url.origin !== location.origin) return; // Firestore/Auth tự xử lý offline
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req)));
});
