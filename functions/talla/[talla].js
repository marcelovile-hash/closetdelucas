/* Link por talla: closetdelucas.pages.dev/talla/L
   - WhatsApp, Facebook, etc. reciben una página mínima con la vista previa (foto, cantidad y precio al día).
   - Las personas van directo a la tienda ya filtrada: /?talla=L
   La foto (tallas/L.jpg) la arma el panel de la dueña al cargar; ver actualizarTarjetasTalla() en index.html. */
const PRUEBA = /(^|\.)dev\.closetdelucas\.pages\.dev$/;
const ROBOT = /whatsapp|facebookexternalhit|facebot|bot\b|crawl|spider|preview|slurp/i;
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

async function datosTalla(talla, origen) {
  const prueba = PRUEBA.test(new URL(origen).hostname);
  const base = prueba ? "https://rindtvaucljwpjpukern.supabase.co" : "https://mqgzvrzopvdlvswevvfm.supabase.co";
  const apikey = prueba ? "sb_publishable_A25G7NUUqEuFiS_EbW2o-w_9MhLcd9k" : "sb_publishable_ABHAmlcRdaeD22gklL0b_g_ur2ZbNIt";
  const foto = `${base}/storage/v1/object/public/closet-media/tallas/${talla}.jpg`;
  const corte = () => AbortSignal.timeout(4000);
  const [prendas, hayFoto] = await Promise.all([
    fetch(`${base}/rest/v1/products?select=id,price,category&status=eq.disponible&size=eq.${talla}&order=id.desc`, { headers: { apikey }, signal: corte() })
      .then(r => r.ok ? r.json() : null).catch(() => null),
    fetch(foto, { method: "HEAD", signal: corte() }).then(r => r.ok).catch(() => false)
  ]);
  return { prendas, foto: hayFoto ? foto : null };
}

export async function onRequestGet({ request, params }) {
  const url = new URL(request.url);
  let talla = String(params.talla || "").toUpperCase();
  if (talla === "XXL") talla = "2XL";
  if (!/^(XS|S|M|L|[2-5]?XL)$/.test(talla)) return Response.redirect(`${url.origin}/`, 302);

  const ua = request.headers.get("user-agent") || "";
  const destino = new URL("/", url.origin);
  for (const k of ["utm_source", "de", "fbclid"]) if (url.searchParams.has(k)) destino.searchParams.set(k, url.searchParams.get(k));
  destino.searchParams.set("talla", talla);
  // WhatsApp no dice de dónde viene la visita: sin otra pista, se cuenta como WhatsApp (para eso es este link).
  if (![...destino.searchParams.keys()].some(k => k !== "talla") && !request.headers.get("referer") && !/FBAN|FBAV/.test(ua)) destino.searchParams.set("de", "whatsapp");

  const comun = { "Cache-Control": "no-store", "Vary": "User-Agent", "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "strict-origin-when-cross-origin" };
  if (!ROBOT.test(ua)) return new Response(null, { status: 302, headers: { ...comun, Location: destino.href } });

  const { prendas, foto } = await datosTalla(talla, url.origin);
  let titulo = `Closet de Lucas · Poleras en talla ${talla}`;
  let texto = "Elige la tuya y pídela por WhatsApp. Envíos a toda Bolivia.";
  let imagen = `${url.origin}/vista-previa.jpg`;
  if (prendas && !prendas.length) texto = `Por ahora no queda ninguna en talla ${talla}. Mira las otras tallas disponibles.`;
  if (prendas && prendas.length) {
    const n = prendas.length, desde = Math.min(...prendas.map(p => Number(p.price)));
    const que = prendas.some(p => /buzo/i.test(p.category || "")) ? "prenda" : "polera";
    titulo = `${n} ${que}${n === 1 ? "" : "s"} en talla ${talla} · ${n === 1 ? "" : "desde "}Bs ${desde}`;
    // El ?v= cambia cuando cambian las prendas de la foto, para que no se muestre una imagen vieja.
    if (foto) imagen = `${foto}?v=${prendas.slice(0, 6).map(p => p.id).join("-")}`;
  }
  const html = `<!DOCTYPE html>
<html lang="es"><head>
<meta charset="UTF-8" />
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(texto)}" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="Closet de Lucas" />
<meta property="og:locale" content="es_BO" />
<meta property="og:url" content="${url.origin}/talla/${talla}" />
<meta property="og:title" content="${esc(titulo)}" />
<meta property="og:description" content="${esc(texto)}" />
<meta property="og:image" content="${esc(imagen)}" />
<meta property="og:image:type" content="image/jpeg" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
</head><body>
<a href="${esc(destino.href)}">Ver talla ${talla} en Closet de Lucas</a>
<script>location.replace(${JSON.stringify(destino.href).replace(/</g, "\\u003c")})</script>
</body></html>`;
  return new Response(html, { headers: { ...comun, "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'" } });
}
