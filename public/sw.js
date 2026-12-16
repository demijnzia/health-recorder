// Notifications only. Nothing is cached, so the app always loads the latest version.
self.addEventListener("push", (event) => {
  let msg = {};
  try { msg = event.data.json(); } catch { /* fall through to defaults */ }
  self.navigator.setAppBadge?.(1).catch(() => {}); // red badge on the icon, where the phone supports it
  event.waitUntil(self.registration.showNotification(msg.title || "Nightly Ledger", {
    body: msg.body || "Today's log isn't finished.",
    icon: msg.icon || "/moon-calm.png",
    tag: "daily-reminder",
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (open.length) return open[0].focus();
    return self.clients.openWindow("/");
  })());
});
