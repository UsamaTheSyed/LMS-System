self.addEventListener("install", (event) =>
  event.waitUntil(
    caches
      .open("educore-v2")
      .then((cache) =>
        cache.addAll([
          "/",
          "/app.js",
          "/operations.js",
          "/style.css",
          "/icons.js",
          "/font.woff2",
          "/school.svg",
          "/logo.svg",
        ]),
      ),
  ),
);
self.addEventListener("fetch", (event) => {
  if (
    event.request.method === "GET" &&
    new URL(event.request.url).origin === location.origin
  )
    event.respondWith(
      fetch(event.request).catch(() => caches.match(event.request)),
    );
});
