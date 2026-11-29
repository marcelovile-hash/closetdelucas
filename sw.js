/* Closet de Lucas — alertas de pedidos (Web Push).
   Este archivo NO guarda nada en caché ni toca la navegación: solo recibe avisos y los muestra. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("push", event => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (_) { d = { title: "Closet de Lucas", body: event.data ? event.data.text() : "" }; }
  const title = d.title || "Closet de Lucas";
  event.waitUntil(self.registration.showNotification(title, {
    body: d.body || "Hay un pedido para atender.",
    icon: "icon-192.png",
    badge: "icon-192.png",
    tag: d.tag || "pedido",               // la misma etiqueta reemplaza el aviso anterior (no se apilan)
    renotify: true,                        // vuelve a sonar aunque reemplace a otro
    requireInteraction: true,              // se queda en pantalla hasta que ella lo toque
    vibrate: [250, 120, 250, 120, 400],
    data: { url: d.url || "./#pedidos" }
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "./#pedidos", self.registration.scope).href;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) {
      if (c.url.startsWith(self.registration.scope) && "focus" in c) {
        await c.focus();
        if ("navigate" in c) { try { await c.navigate(url); } catch (_) {} }
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});
