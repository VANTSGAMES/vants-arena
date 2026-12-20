# Entorno de ChatGPT Codex para vants-arena

Codex y Claude Code trabajan igual en este repo:
- siguen las mismas reglas (`AGENTS.md`);
- preparan el entorno con el mismo script (`scripts/preparar-entorno.sh`);
- pasan las mismas pruebas;
- siguen el mismo camino a producción: rama → PR → «Pruebas arena» → fusionar en `main` → Cloudflare despliega.

## Crear el entorno (una vez, en chatgpt.com)

1. Abre **chatgpt.com/codex** → **Settings** → **Environments** → **Create environment**.
2. **Repositorio:** `VANTSGAMES/vants-arena`. Si no aparece, conecta GitHub en Codex y dale acceso a ese repo.
3. **Nombre:** `vants-arena`.
4. **Imagen:** la universal, con **Node 22**.
5. **Setup script:**
   ```bash
   bash scripts/preparar-entorno.sh
   ```
6. **Maintenance script**, para contenedores guardados en caché:
   ```bash
   npm ci
   ```
7. **Variables de entorno y secretos:** ninguno. No pongas tokens de Cloudflare ni claves de terceros: no hacen falta para trabajar ni para desplegar.
8. **Acceso a internet del agente:** desactivado. Las pruebas no salen a la red. Si alguna tarea lo necesita, actívalo solo para esa tarea y solo para los dominios necesarios.

## Cómo trabaja Codex aquí

- **Al empezar cada tarea:** lee `AGENTS.md` (lo hace solo) y mira los PR abiertos.
- **Ramas:** `codex/<tema>`. Las de Claude empiezan por `claude/`.
- **Antes de proponer el PR:** `npm test` tiene que pasar. Si añade una prueba sin navegador, la pone también en `test:worker`.
- **Al terminar:** Codex abre el PR y «Pruebas arena» corre en GitHub.
- **Fusionar:** lo hace el propietario. Al fusionar en `main`, Cloudflare despliega `vants-web` (Workers Builds).

## Comprobar que el entorno funciona

Pídele a Codex:

> Ejecuta `npm test` y dime cuántas pruebas pasan.

Ahora mismo deben pasar las 68.
