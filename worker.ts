// Punto de entrada del Worker de Cloudflare (wrangler.jsonc → "main").
//
// Envuelve al Worker que genera OpenNext para responder las imágenes /media/…
// desde la caché de Cloudflare SIN pasar por Next.js. Cada página muestra
// decenas de imágenes, y en el plan gratuito de Workers (≈10 ms de CPU por
// petición) hacerlas pasar todas por Next.js provocaba el error 1102
// «Worker exceeded resource limits» al navegar rápido.
//
// Si la imagen no está en caché, sigue a la ruta app/media/[...ruta], que la
// trae de Supabase y la guarda en esta misma caché con la misma clave.

// @ts-ignore `.open-next/worker.js` se genera al compilar (opennextjs-cloudflare build)
import { default as openNext } from "./.open-next/worker.js";

type Contexto = { waitUntil(p: Promise<unknown>): void; passThroughOnException(): void };
type Manejador = { fetch(request: Request, env: unknown, ctx: Contexto): Promise<Response> };

export default {
  async fetch(request: Request, env: unknown, ctx: Contexto): Promise<Response> {
    const url = new URL(request.url);
    if ((request.method === "GET" || request.method === "HEAD") && url.pathname.startsWith("/media/")) {
      // Misma clave que usa app/media/[...ruta]/route.ts: sin query.
      const cache = (globalThis.caches as (CacheStorage & { default?: Cache }) | undefined)?.default;
      const guardada = await cache?.match(new Request(url.origin + url.pathname));
      if (guardada) return guardada;
    }
    return (openNext as Manejador).fetch(request, env, ctx);
  },
};

// @ts-ignore Clases que exporta OpenNext; este sitio no las usa, pero se re-exportan como indica su guía.
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";
