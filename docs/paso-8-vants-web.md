# Preparación de vants-web

El archivo independiente de Wrangler es `wrangler.vants-web.json`. No declara dominios ni rutas de zona.
El flujo de main sigue usando wrangler.toml para desplegar vants-arena-preview.
La entrada nueva reutiliza la web compilada y el código de sesión de Arena.

## Verificación local

Con Node 22, ejecutar los siguientes comandos desde la raíz en un entorno limpio.

```sh
npm ci
npm install --no-save playwright@1.63.0
npx playwright install --with-deps chromium
npm test
npx wrangler deploy --dry-run --config wrangler.vants-web.json
npx wrangler deploy --dry-run
```

Los tests simulan dominios en Miniflare con D1 sintética y servicios locales.
El empaquetado comprueba los destinos y enlaces declarados. Las dos operaciones dejan intactos
los recursos remotos. Para probar el router localmente hay que simular uno de los nombres
de host admitidos, tal como hace tests/vants-web.test.mjs.

## Alcance previsto por host

| Host simulado | Superficie |
| --- | --- |
| vants-web.vants.workers.dev | Portada, estáticos de lectura, salud local y descubrimiento público de identidad. Sin sesión, API de jugador ni puente. |
| arena.vants.cc | Arena, login, descubrimiento y salud. Sin acceso a la API antigua. |
| vants.cc | La misma Arena y la selección de contratos de compatibilidad descrita abajo. |
| www.vants.cc | GET y HEAD redirigen a vants.cc con la consulta original. Las escrituras reciben 405. |

Las comprobaciones locales /healthz y /api/health solo prueban que responde el Worker.
Las cookies de sesión se mantienen en el host donde se emiten.

## Compatibilidad temporal en vants.cc

La lista exacta de métodos e identificadores está en src/vants-web.js.
Cada petición se delega una vez mediante un enlace de servicio, sin solicitudes HTTP de respaldo.

| Destino | Contratos seleccionados |
| --- | --- |
| VANTS_WEB → vants | Catálogo, competiciones, inscripciones, salas en vivo, lecturas de canales y FACEIT, clips destacados, salud del bot y Clipper, lectura y subida de vídeos y miniaturas. |
| VANTS_INT → vants-integraciones | Login y claves públicas, instalador de PC, IA, consultas de cuenta, equipos y clips. Se elimina el prefijo /int o /api para las rutas que lo requieren. El servicio decide si acepta cada subida y conserva el estado 410 de los enlaces desactivados. |
| VANTS_FN → vants-functions | Vinculación de cuentas, inicio de pago y webhook de Stripe. Se conserva el prefijo /fn, la firma y el cuerpo original. |

El nuevo Worker no declara las bases antiguas, KV ni claves de terceros.
No sirve las páginas de la web anterior. Quedan fuera la administración, los borrados de clips,
la gestión de resultados y los módulos antiguos de logros e insignias, incluidas las consultas
de perfiles que los calculan. Las aplicaciones que aún los necesiten siguen dependiendo del
servicio anterior. El receptor de FACEIT depende de su propia regla de zona.

## Antes de cualquier cambio de dominio

- Acordar cómo mantener aislados los clientes antiguos que dependen de rutas excluidas. Verificar también los consumidores de matchmaking, las descargas móviles y las URL exactas de webhooks.
- Obtener autorización para desplegar y validar primero el host workers.dev. Comprobar después en un entorno controlado las devoluciones OAuth, la firma de Stripe, las salas WebSocket y las respuestas reales de cada enlace. Los dobles locales no validan proveedores.
- Actualizar la copia de datos de jugadores con las tablas arena_* y comprobar su integridad antes de mover dominios. Validar el enrutamiento de FACEIT y preparar la reversión.
- Conservar vants mientras VANTS_WEB dependa de él. Apuntar ese enlace al propio vants-web produciría un ciclo. Migrar primero las dependencias de D1, KV y salas, y verificar los consumidores antes de plantear una retirada por separado con autorización explícita.
