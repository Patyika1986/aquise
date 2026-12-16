self.addEventListener("push", (e) =>
  e.waitUntil(
    self.registration.showNotification("Peters Digital Factory", {
      body: e.data.text(),
      icon: "/brand.png",
      tag: "agenda",
    }),
  ),
);
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow("/"));
});
