# Pedir clips desde VANTS PC

VANTS PC no habla con Allstar. Llama a la web de VANTS con la sesión del jugador, y VANTS hace el resto:
comprueba el plan, el límite, el Steam vinculado y el enlace, y pide a Allstar la mejor jugada de ese
SteamID. La clave de Allstar no sale de `vants-integraciones`.

Estas rutas ya están en producción: son las que usa «Tus clips» en la web.

## Cómo llamar

- Desde el **proceso principal** de Electron (como `enviarASitio` en `apps/desktop/authLauncher.js`), no desde
  la página: la API no contesta a la comprobación previa (`OPTIONS`) que hace el navegador.
- Cabecera `Authorization: Bearer <access_token>`, el que ya usa el launcher
  (`POST https://vants.cc/int/auth/refresh`, dura 1 hora).

## Pedir el clip de una partida

```
POST https://vants.cc/api/arena/clips/pedir
Content-Type: application/json

{ "demo": "http://replay123.valve.net/730/<15 a 25 cifras>_<1 a 12 cifras>.dem.bz2" }
```

Con `200 { "ok": true }` el clip queda pedido y llega más tarde. Si no, `{ "ok": false, "error": "…" }`:

| Estado | `error` | Qué pasa |
| --- | --- | --- |
| 400 | `demo_invalida` | El enlace no es la descarga de una demo de Valve |
| 401 | `sin_sesion` | Renovar la sesión y repetir |
| 403 | `plan_requerido` | El jugador no tiene un plan de pago |
| 409 | `steam_requerido` | Falta vincular Steam en Configuración › Conexiones |
| 409 | `allstar_requerido` | Falta conectar Allstar en Configuración › Conexiones |
| 409 | `ya_pedida` | Esa partida ya se pidió |
| 410 | `demo_caducada` | Valve ya no la tiene |
| 422 | `demo_rechazada` | Allstar no la aceptó |
| 429 | `limite_semanal` | Ya gastó los de la semana |
| 503 | `servicio_no_disponible` | Reintentar más tarde |

## Ver los clips

```
GET https://vants.cc/api/arena/clips
```

Devuelve `{ ok, limite, usados, steam, vuelve?, clips, propios, conexion }`:

- `limite` y `usados`: cuántos puede pedir cada siete días y cuántos lleva. `vuelve`: cuándo recupera uno.
- `clips`: los pedidos desde VANTS, con `estado` `creando`, `listo` (con `titulo`, `poster` y `enlace`) o `fallo`.
- `propios`: los que el jugador ya tenía en Allstar. No gastan nada.

## Antes de enviar solo

Cada petición gasta uno de los de la semana (PRO 3, CREATOR y SOCIO 6) y créditos de Allstar. Si se envía cada
partida según se juega, se gastan en las primeras. Hay que mirar `limite - usados` antes y elegir cuáles.

## De dónde sale el enlace de la partida

VANTS PC todavía no lee partidas. Esto es lo que hace
[CS Demo Manager](https://github.com/akiver/cs-demo-manager) (código público, revisado en `94132b41`).
**Sin probar todavía con un CS2 real.**

- Junto a una demo descargada puede haber un `<nombre>.dem.info`: un protobuf
  `CDataGCCStrike15_v2_MatchInfo`. El enlace es el campo `map` del último elemento de `roundstatsall`, que
  también trae las bajas de cada jugador (sirve para elegir las mejores partidas).
- Para las que no se han descargado, pide la lista de partidas a los servidores de CS2 a través del Steam
  abierto, con un programa aparte, y **cierra CS2** para hacerlo. Es invasivo: antes de hacer algo así, lo
  decide el propietario.

## Lo que no vale

- Los vídeos que graba el Clipper: VANTS pide el clip a partir de la demo de la partida, no de un vídeo.
- Partidas de FACEIT: falta el permiso de descargas de FACEIT.
