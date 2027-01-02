// Las direcciones de la web anterior (las que siguen en Google, en Discord, en los avisos y en los correos de VANTS)
// abren su sección de la nueva. Las que no la tienen dan la 404 de la web nueva.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';

const CON_SECCION = {
  '/#torneos': ['/torneos', '/sala', '/sala?prueba', '/5v5', '/pvp', '/plataformas', '/donde-jugar', '/jugar', '/play', '/torneos/competir', '/torneos/crear', '/torneos/crear?juego=cs2', '/juegos', '/juegos/valorant', '/copas', '/agenda', '/partidos', '/bracket', '/llaves', '/ligas',
    '/es/tournaments/cs2/upcoming', '/en/tournaments/valorant/archive', '/pt/tournaments', '/torneos/No%20vale'],
  '/#torneos?copa-cs2-enero': ['/torneos/copa-cs2-enero'],
  '/#torneos?finalizados': ['/resultados'],
  '/#torneos?mios': ['/mi-calendario', '/perfil/torneos'],
  '/#ranking': ['/clasificacion', '/ranking', '/rankings', '/rangos', '/ranked', '/rankeds', '/jugadores', '/jugadores/feiss'],
  '/#equipos': ['/equipos', '/equipos/meta-sports', '/equipo-vants', '/comunidad/lfg'],
  '/#equipos?mios': ['/mi-equipo', '/mi-equipo/plantilla'],
  '/#novedades': ['/noticias', '/novedades', '/eventos', '/comunidad/eventos', '/noticias/No%20vale'],
  '/#novedades?temporada-4': ['/noticias/temporada-4'],
  '/#inicio': ['/comunidad', '/comunidad/foro', '/comunidad/votaciones', '/en-vivo', '/streams', '/creadores', '/historia', '/arena-3d'],
  '/#recompensas': ['/recompensas', '/inventario', '/comunidad/misiones'],
  '/#recompensas?codigo': ['/canjear'],
  '/#perfil': ['/resumen', '/estadisticas', '/progreso', '/track', '/track/mis-estadisticas', '/perfil/estadisticas', '/workspace', '/nube'],
  '/#u/a8a8e1459d18d86b': ['/u/a8a8e1459d18d86b'],
  '/#u/jhoan': ['/u/jhoan', '/u/Jhoan'],
  '/#perfil/logros': ['/logros', '/insignias', '/perfil/logros'],
  '/#perfil?movimientos': ['/perfil/creditos'],
  // La vuelta de conectar YouTube desde VANTS PC.
  '/youtube?estado=conectado': ['/perfil/creditos?youtube=conectado'],
  '/youtube?estado=cancelado': ['/perfil/creditos?youtube=cancelado'],
  '/youtube?estado=error&motivo=sin_canal': ['/perfil/creditos?youtube=error&motivo=sin_canal'],
  '/youtube?estado=error&motivo=error': ['/perfil/creditos?youtube=%3Cb%3E&motivo=%3Cb%3E'],
  '/#perfil/historial': ['/perfil/partidas'],
  '/#guia': ['/guia', '/ecosistema'],
  // Las direcciones cortas de las secciones nuevas, para compartirlas.
  '/#configuracion': ['/perfil/ajustes', '/configuracion'],
  '/#configuracion/conexiones': ['/perfil/cuentas', '/cuentas', '/es/settings/connections'],
  // La vuelta de vincular una cuenta: Conexiones dice si salió bien o por qué no.
  '/#configuracion/conexiones?linked=epic': ['/perfil/cuentas?linked=epic', '/es/settings/connections?linked=epic'],
  '/#configuracion/conexiones?linkerr=proveedor_server_error': ['/es/settings/connections?linkerr=proveedor_server_error'],
  '/#configuracion/conexiones?linkerr=error': ['/perfil/cuentas?linkerr=%3Cscript%3E', '/es/settings/connections?linkerr=', '/perfil/cuentas?linkerr=fetch%20failed'],
  '/#planes': ['/planes', '/membresias', '/recargar', '/membresias?utm_source=ig', '/tienda', '/tienda/pases'],
  '/#cs2/clips': ['/clips', '/clips/recientes', '/clips/juego', '/highlights'],
  '/#cs2/clips/manage': ['/clips/publicar', '/clips/biblioteca'],
  // La vuelta de Stripe.
  '/#planes?pago=hecho': ['/membresias?paid=pro', '/transacciones?paid=pase'],
  '/#planes?pago=cancelado': ['/membresias?paid=cancel', '/transacciones?paid=cancel'],
  '/#configuracion/plan': ['/transacciones'],
  '/entrar': ['/registro', '/recuperar', '/login'],
  '/ui/vants-emblema-v.png': ['/favicon.ico'],
  '/ui/vants-compartir.jpg': ['/og.png', '/img/og.jpg'],
  '/#soporte': ['/soporte', '/perfil/soporte', '/ayuda', '/servicios'],
  '/descargas': ['/descargar', '/apps', '/clipper', '/VANTSMovil.apk'],
  '/marcas': ['/patrocinadores', '/patrocinantes', '/patrocinio', '/sponsors', '/colabora', '/colaborar'],
};

async function preparar(t) {
  const e = await crearEntorno({ web: true });
  t.after(() => e.dispose());
  return { e, pedir: (url, init) => e.mf.dispatchFetch(url, { redirect: 'manual', ...init }) };
}

test('las direcciones antiguas con sección nueva la abren en los dos dominios', async (t) => {
  const { pedir } = await preparar(t);
  for (const host of ['vants.cc', 'arena.vants.cc']) {
    for (const [destino, rutas] of Object.entries(CON_SECCION)) {
      for (const ruta of rutas) {
        for (const metodo of ['GET', 'HEAD']) {
          const r = await pedir(`https://${host}${ruta}`, { method: metodo });
          assert.equal(r.status, 302, `${metodo} ${host}${ruta}`);
          assert.equal(r.headers.get('location'), `https://${host}${destino}`, ruta);
        }
      }
    }
  }
  const conBarra = await pedir('https://vants.cc/torneos/');
  assert.equal(conBarra.headers.get('location'), 'https://vants.cc/#torneos');
});

test('una dirección que no existe da la página 404 de la web nueva', async (t) => {
  const { pedir } = await preparar(t);
  for (const ruta of ['/control', '/publicar', '/ai/', '/blog', '/.mcp.json', '/pro/usuario', '/perfil/creditos/otra', '/kick/', '/arena.php']) {
    const r = await pedir('https://vants.cc' + ruta);
    assert.equal(r.status, 404, ruta);
    assert.equal(r.headers.get('cache-control'), 'no-store', ruta);
    assert.match(await r.text(), /Esta página no existe/, ruta);
    const cabeza = await pedir('https://vants.cc' + ruta, { method: 'HEAD' });
    assert.equal(cabeza.status, 404, ruta);
  }
  const envio = await pedir('https://vants.cc/graphql', { method: 'POST', body: '{}' });
  assert.equal(envio.status, 404);
  assert.deepEqual(await envio.json(), { ok: false, error: 'no_encontrado' });
});

test('los archivos que verifican el dominio salen directos', async (t) => {
  const { pedir } = await preparar(t);
  for (const n of ['c8812910616d7748', '80230e398ba4bb1f', 'da687349417bc44b']) {
    const r = await pedir(`https://vants.cc/google${n}.html`);
    assert.equal(r.status, 200, n);
    assert.equal((await r.text()).trim(), `google-site-verification: google${n}.html`);
  }
  assert.equal((await (await pedir('https://vants.cc/riot.txt')).text()).trim(), '383dea30-3123-4203-b2f8-367829724230');
  const manicule = 'manicule-verification-a67a4f45-5e2f-42f6-a9d9-491bbb26def2';
  for (const ruta of ['/', '/.well-known/']) assert.equal((await pedir(`https://vants.cc${ruta}${manicule}.txt`)).status, 200, ruta);
});

test('www.vants.cc redirige con 301 a vants.cc conservando ruta y consulta', async (t) => {
  const { pedir } = await preparar(t);
  for (const ruta of ['/', '/pagina?x=1', '/entrar']) {
    const r = await pedir('https://www.vants.cc' + ruta);
    assert.equal(r.status, 301, ruta);
    assert.equal(r.headers.get('location'), 'https://vants.cc' + ruta);
  }
});

test('solo se redirigen las lecturas', async (t) => {
  const { pedir } = await preparar(t);
  const r = await pedir('https://vants.cc/torneos', { method: 'POST' });
  assert.notEqual(r.status, 302);
});

test('el mapa del sitio y robots.txt son de la web nueva y no anuncian páginas que redirigen', async (t) => {
  const { e, pedir } = await preparar(t);
  const robots = await (await pedir('https://vants.cc/robots.txt')).text();
  assert.match(robots, /^Sitemap: https:\/\/vants\.cc\/sitemap\.xml$/m);
  assert.match(robots, /^Disallow: \/api\/$/m);
  const mapa = await pedir('https://vants.cc/sitemap.xml');
  assert.match(mapa.headers.get('content-type'), /xml/);
  const direcciones = [...(await mapa.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.ok(direcciones.includes('https://vants.cc/'));
  for (const d of direcciones) {
    const r = await e.mf.dispatchFetch(d, { redirect: 'manual' });
    assert.equal(r.status, 200, d);
  }
});

test('la portada se puede encontrar en Google y lleva imagen al compartirla', async (t) => {
  const { pedir } = await preparar(t);
  const html = await (await pedir('https://vants.cc/')).text();
  assert.doesNotMatch(html, /noindex/);
  assert.match(html, /<meta property="og:image" content="https:\/\/vants\.cc\/ui\/val-compartir\.jpg">/);
  for (const ruta of ['/ui/val-compartir.jpg', '/ui/vants-compartir.jpg', '/apple-touch-icon.png']) {
    const r = await pedir('https://vants.cc' + ruta);
    assert.equal(r.status, 200, ruta);
    assert.match(r.headers.get('content-type'), /^image\//, ruta);
  }
});
