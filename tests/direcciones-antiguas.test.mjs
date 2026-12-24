// Las direcciones de la web anterior que ya tienen sección en la nueva (las que siguen en Google, en
// Discord, en los avisos y en los correos de VANTS) abren esa sección y no llegan al Worker `vants`.
// Las que todavía no la tienen siguen pasando: cada una se quita de aquí cuando se porta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';

const CON_SECCION = {
  '/#cs2/play': ['/play'],
  '/#torneos': ['/torneos', '/torneos/competir', '/juegos', '/juegos/valorant', '/copas', '/agenda', '/partidos', '/bracket', '/llaves', '/ligas',
    '/es/tournaments/cs2/upcoming', '/en/tournaments/valorant/archive', '/pt/tournaments', '/torneos/No%20vale'],
  '/#torneos?copa-cs2-enero': ['/torneos/copa-cs2-enero'],
  '/#torneos?proponer': ['/torneos/crear', '/torneos/crear?juego=cs2'],
  '/#torneos?finalizados': ['/resultados'],
  '/#torneos?mios': ['/mi-calendario', '/perfil/torneos'],
  '/#ranking': ['/clasificacion', '/ranking', '/rankings', '/rangos', '/ranked', '/rankeds', '/jugadores', '/jugadores/feiss'],
  '/#equipos': ['/equipos', '/equipos/meta-sports', '/equipo-vants', '/sala', '/comunidad/lfg'],
  '/#equipos?mios': ['/mi-equipo', '/mi-equipo/plantilla'],
  '/#novedades': ['/noticias', '/eventos', '/comunidad/eventos', '/noticias/No%20vale'],
  '/#novedades?temporada-4': ['/noticias/temporada-4'],
  '/#inicio': ['/comunidad', '/comunidad/foro', '/comunidad/votaciones', '/en-vivo', '/streams', '/creadores', '/historia', '/arena-3d'],
  '/#recompensas': ['/inventario', '/comunidad/misiones'],
  '/#recompensas?codigo': ['/canjear'],
  '/#perfil': ['/resumen', '/estadisticas', '/progreso', '/track', '/track/mis-estadisticas', '/perfil/estadisticas', '/workspace', '/nube'],
  '/#u/a8a8e1459d18d86b': ['/u/a8a8e1459d18d86b'],
  '/#u/jhoan': ['/u/jhoan', '/u/Jhoan'],
  '/#perfil/logros': ['/logros', '/insignias', '/perfil/logros'],
  '/#perfil?movimientos': ['/perfil/creditos'],
  '/#perfil/historial': ['/perfil/partidas'],
  '/#configuracion': ['/perfil/ajustes'],
  '/#configuracion/conexiones': ['/perfil/cuentas', '/es/settings/connections'],
  // La vuelta de vincular una cuenta: Conexiones dice si salió bien o por qué no.
  '/#configuracion/conexiones?linked=epic': ['/perfil/cuentas?linked=epic', '/es/settings/connections?linked=epic'],
  '/#configuracion/conexiones?linkerr=proveedor_server_error': ['/es/settings/connections?linkerr=proveedor_server_error'],
  '/#configuracion/conexiones?linkerr=error': ['/perfil/cuentas?linkerr=%3Cscript%3E', '/es/settings/connections?linkerr=', '/perfil/cuentas?linkerr=fetch%20failed'],
  '/#planes': ['/membresias', '/recargar', '/membresias?utm_source=ig', '/tienda', '/tienda/pases'],
  '/#cs2/clips': ['/clips', '/clips/recientes', '/clips/juego', '/clips/seo'],
  '/#cs2/clips/manage': ['/clips/publicar', '/clips/biblioteca'],
  // La vuelta de Stripe.
  '/#planes?pago=hecho': ['/membresias?paid=pro', '/transacciones?paid=pase'],
  '/#planes?pago=cancelado': ['/membresias?paid=cancel', '/transacciones?paid=cancel'],
  '/#configuracion/plan': ['/transacciones'],
  '/entrar': ['/registro', '/recuperar'],
  '/#soporte': ['/soporte', '/perfil/soporte', '/ayuda', '/guia', '/servicios'],
  '/descargas': ['/descargar', '/apps'],
  '/marcas': ['/patrocinadores', '/patrocinantes', '/patrocinio', '/sponsors', '/colabora', '/colaborar'],
};

// Sin sección nueva todavía: las atiende `vants` (docs/web-anterior.md dice qué falta en cada una).
// Las dos de «comprobacion-despliegue» las mira el despliegue de `vants`: si dejan de llegarle, se revierte.
const SIN_SECCION = ['/control', '/control/usuarios', '/publicar', '/perfil/creditos?youtube=ok', '/ai/',
  '/comprobacion-despliegue', '/comprobacion-despliegue/pagina'];

async function preparar(t) {
  const legado = [];
  const e = await crearEntorno({
    web: true,
    legado: { fetch: (r) => { const u = new URL(r.url); legado.push(u.pathname + u.search); return new Response('antigua', { headers: { 'content-type': u.pathname.endsWith('.txt') ? 'text/plain' : 'text/html; charset=utf-8' } }); } },
  });
  t.after(() => e.dispose());
  return { e, legado, pedir: (url, init) => e.mf.dispatchFetch(url, { redirect: 'manual', ...init }) };
}

test('las direcciones antiguas con sección nueva la abren en los dos dominios, sin pasar por vants', async (t) => {
  const { legado, pedir } = await preparar(t);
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
  assert.deepEqual(legado, []);
});

test('las que aún no tienen sección siguen abriendo la página anterior', async (t) => {
  const { legado, pedir } = await preparar(t);
  for (const ruta of SIN_SECCION) {
    const r = await pedir('https://vants.cc' + ruta);
    assert.equal(r.status, 200, ruta);
    assert.equal(await r.text(), 'antigua', ruta);
  }
  assert.deepEqual(legado, SIN_SECCION);
});

test('una dirección que no existe da la página 404 de la web nueva, nunca la anterior', async (t) => {
  const { pedir } = await preparar(t);
  for (const ruta of ['/blog', '/valorant', '/partidas/123', '/.mcp.json', '/controles', '/perfil/creditos/otra']) {
    const r = await pedir('https://vants.cc' + ruta);
    assert.equal(r.status, 404, ruta);
    const html = await r.text();
    assert.match(html, /Esta página no existe/, ruta);
    assert.doesNotMatch(html, /antigua/, ruta);
    const cabeza = await pedir('https://vants.cc' + ruta, { method: 'HEAD' });
    assert.equal(cabeza.status, 404, ruta);
  }
});

test('los archivos y las verificaciones de la web anterior siguen saliendo', async (t) => {
  const { pedir } = await preparar(t);
  for (const ruta of ['/riot-verificacion.txt', '/googlec8812910616d7748.html']) {
    const r = await pedir('https://vants.cc' + ruta);
    assert.equal(r.status, 200, ruta);
    assert.equal(await r.text(), 'antigua', ruta);
  }
});

test('solo se redirigen las lecturas', async (t) => {
  const { pedir } = await preparar(t);
  const r = await pedir('https://vants.cc/torneos', { method: 'POST' });
  assert.notEqual(r.status, 302);
});

test('el mapa del sitio y robots.txt son de la web nueva y no anuncian páginas que redirigen', async (t) => {
  const { e, legado, pedir } = await preparar(t);
  const robots = await (await pedir('https://vants.cc/robots.txt')).text();
  assert.match(robots, /^Sitemap: https:\/\/vants\.cc\/sitemap\.xml$/m);
  assert.match(robots, /^Disallow: \/api\/$/m);
  const mapa = await pedir('https://vants.cc/sitemap.xml');
  assert.match(mapa.headers.get('content-type'), /xml/);
  const direcciones = [...(await mapa.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.ok(direcciones.includes('https://vants.cc/'));
  assert.deepEqual(legado, []);
  for (const d of direcciones) {
    const r = await e.mf.dispatchFetch(d, { redirect: 'manual' });
    assert.equal(r.status, 200, d);
  }
});
