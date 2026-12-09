// Actions des notifications (Fait / Reporter) relayées à l'application ouverte.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const data = { type: 'notif-action', key: e.notification.data?.key, action: e.action || 'open' };
    for (const c of all) { c.postMessage(data); if ('focus' in c) { await c.focus(); return; } }
    if (self.clients.openWindow) await self.clients.openWindow('./#/rappels');
  })());
});
