-- Esquema arena_* idéntico al de producción (vantsgg-data-v1) + filas SINTÉTICAS.
-- Nunca copiar aquí filas reales: contienen emails.
CREATE TABLE arena_accounts (
  id TEXT PRIMARY KEY,
  imported_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE arena_avatar_assets(pid TEXT PRIMARY KEY, mime TEXT, legacy_content TEXT NOT NULL);
CREATE TABLE arena_identity_links (
  provider TEXT NOT NULL CHECK(provider IN ('google','discord','steam','email')),
  provider_subject TEXT NOT NULL,
  account_id TEXT NOT NULL REFERENCES arena_accounts(id),
  PRIMARY KEY(provider,provider_subject)
);
CREATE INDEX arena_identity_links_account_idx ON arena_identity_links(account_id);
CREATE TABLE arena_migration_journal (
  dataset TEXT NOT NULL,
  entity TEXT NOT NULL,
  row_count INTEGER NOT NULL,
  checked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(dataset, entity)
);
CREATE TABLE arena_migration_rows (
  dataset TEXT NOT NULL,
  entity TEXT NOT NULL,
  source_key TEXT NOT NULL,
  payload TEXT NOT NULL CHECK(json_valid(payload)),
  PRIMARY KEY(dataset, entity, source_key)
);
CREATE TABLE arena_profiles (
  legacy_subject TEXT PRIMARY KEY,
  nickname TEXT,
  updated_at TEXT
);
INSERT INTO arena_accounts (id) VALUES ('google-oauth2|111'), ('google-oauth2|222');
INSERT INTO arena_identity_links (provider, provider_subject, account_id) VALUES
  ('google', '111', 'google-oauth2|111'),
  ('email', 'jhoan@correo.test', 'google-oauth2|111'),
  ('google', '222', 'google-oauth2|222');
INSERT INTO arena_profiles (legacy_subject, nickname, updated_at) VALUES
  ('google-oauth2|111', 'Jhoan', '2026-12-01T00:00:00Z'),
  ('google-oauth2|222', 'OtroJugador', '2026-12-01T00:00:00Z'),
  ('auth0|333', 'Fantasma', '2026-12-01T00:00:00Z');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_creditos', 'google-oauth2|111', '{"auth0_sub": "google-oauth2|111", "saldo": 250, "ultimo_bono": "2026-12-10", "racha": 3, "actualizado": "2026-12-10 10:00:00"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_creditos', 'google-oauth2|222', '{"auth0_sub": "google-oauth2|222", "saldo": 999, "ultimo_bono": "2026-12-10", "racha": 9, "actualizado": "2026-12-10 10:00:00"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_creditos', 'auth0|333', '{"auth0_sub": "auth0|333", "saldo": 777, "ultimo_bono": "2026-12-10", "racha": 7, "actualizado": "2026-12-10 10:00:00"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_creditos_mov', '1', '{"id": 1, "auth0_sub": "google-oauth2|111", "delta": 10, "motivo": "bono-01", "ref": null, "creado": "2026-12-01 10:00:00"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_creditos_mov', '2', '{"id": 2, "auth0_sub": "google-oauth2|111", "delta": 20, "motivo": "bono-02", "ref": null, "creado": "2026-12-02 10:00:00"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_creditos_mov', '3', '{"id": 3, "auth0_sub": "google-oauth2|111", "delta": 30, "motivo": "bono-03", "ref": null, "creado": "2026-12-03 10:00:00"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_creditos_mov', '4', '{"id": 4, "auth0_sub": "google-oauth2|111", "delta": 40, "motivo": "bono-04", "ref": null, "creado": "2026-12-04 10:00:00"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_creditos_mov', '5', '{"id": 5, "auth0_sub": "google-oauth2|111", "delta": 50, "motivo": "bono-05", "ref": null, "creado": "2026-12-05 10:00:00"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_creditos_mov', '6', '{"id": 6, "auth0_sub": "google-oauth2|111", "delta": 60, "motivo": "bono-06", "ref": null, "creado": "2026-12-06 10:00:00"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_creditos_mov', '7', '{"id": 7, "auth0_sub": "google-oauth2|111", "delta": 70, "motivo": "bono-07", "ref": null, "creado": "2026-12-07 10:00:00"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_creditos_mov', '8', '{"id": 8, "auth0_sub": "google-oauth2|111", "delta": 80, "motivo": "bono-08", "ref": null, "creado": "2026-12-08 10:00:00"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_creditos_mov', '9', '{"id": 9, "auth0_sub": "google-oauth2|111", "delta": 90, "motivo": "bono-09", "ref": null, "creado": "2026-12-09 10:00:00"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_creditos_mov', '10', '{"id": 10, "auth0_sub": "google-oauth2|111", "delta": 100, "motivo": "bono-10", "ref": null, "creado": "2026-12-10 10:00:00"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_creditos_mov', '11', '{"id": 11, "auth0_sub": "google-oauth2|111", "delta": 110, "motivo": "bono-11", "ref": null, "creado": "2026-12-11 10:00:00"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_creditos_mov', '12', '{"id": 12, "auth0_sub": "google-oauth2|111", "delta": 120, "motivo": "bono-12", "ref": null, "creado": "2026-12-12 10:00:00"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_creditos_mov', '13', '{"id": 13, "auth0_sub": "google-oauth2|222", "delta": 999, "motivo": "mov-de-otros", "ref": null, "creado": "2026-12-15 10:00:00"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_creditos_mov', '14', '{"id": 14, "auth0_sub": "auth0|333", "delta": 777, "motivo": "mov-fantasma", "ref": null, "creado": "2026-12-16 10:00:00"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_equipos', 'los-v', '{"slug": "los-v", "capitan_sub": "google-oauth2|111", "juego": "cs2", "creado": "2026-11-01 10:00:00"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_equipos', 'otros', '{"slug": "otros", "capitan_sub": "google-oauth2|222", "juego": "valorant", "creado": "2026-11-02 10:00:00"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_equipo_miembros', 'los-v|google-oauth2|111', '{"team_slug": "los-v", "auth0_sub": "google-oauth2|111", "nick": "Jhoan", "rol": "capitan", "unido": "2026-11-01 10:00:00"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_equipo_miembros', 'otros|google-oauth2|222', '{"team_slug": "otros", "auth0_sub": "google-oauth2|222", "nick": "OtroJugador", "rol": "capitan", "unido": "2026-11-02 10:00:00"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_foto', 'e620228b1ea91f51', '{"pid": "e620228b1ea91f51", "mime": "image/png", "url": "https://img.test/111.png", "actualizado": "2026-12-01 10:00:00"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_foto', '1e29c6f952cb9526', '{"pid": "1e29c6f952cb9526", "mime": "image/png", "url": "https://img.test/222.png", "actualizado": "2026-12-01 10:00:00"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'perfiles_publicos', 'google-oauth2|111', '{"auth0_sub": "google-oauth2|111", "nickname": "JhoanPublico", "redes": null, "updated_at": "2026-11-01", "banner": null, "vitrina": null}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'perfiles_publicos', 'google-oauth2|222', '{"auth0_sub": "google-oauth2|222", "nickname": "OtroPublico", "redes": null, "updated_at": "2026-11-01", "banner": null, "vitrina": null}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('main', 'integ_auth_identities', 'google|111', '{"provider": "google", "provider_sub": "111", "canonical_sub": "google-oauth2|111", "email": "jhoan@correo.test", "name": "Jhoan", "avatar_url": null, "creado": "2026-11-01", "ultimo_acceso": "2026-12-01"}');
INSERT INTO arena_migration_rows (dataset, entity, source_key, payload) VALUES ('ach', 'logros', 'google-oauth2|111|medalla', '{"auth0_sub": "google-oauth2|111", "logro": "medalla-secreta"}');

-- Conexiones de los creadores de prueba de Inicio. No basta con figurar en el historial de directos.
CREATE TABLE integ_canales (auth0_sub TEXT PRIMARY KEY, twitch TEXT, kick TEXT);
CREATE TABLE vants_links (auth0_sub TEXT, platform TEXT, handle TEXT, PRIMARY KEY(auth0_sub, platform));
INSERT INTO integ_canales (auth0_sub, twitch, kick) VALUES
  ('prueba|uno', 'vantsgg', NULL),
  ('prueba|dos', NULL, 'feis_vants'),
  ('prueba|doble', 'Amanecer', 'noche'),
  ('prueba|otra', NULL, 'amanecer');
INSERT INTO vants_links (auth0_sub, platform, handle) VALUES
  ('prueba|doble', 'twitch', 'anterior'),
  ('prueba|enlace', 'twitch', 'raro');
