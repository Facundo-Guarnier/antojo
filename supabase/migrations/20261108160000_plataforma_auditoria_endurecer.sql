-- ============================================================
-- Endurecimiento posterior a la auditoría de seguridad e integridad (2026-11-08).
--
--  1. Índice para la purga de `codigos_canjeados` (se filtra por `vence_en`).
--  2. TRUNCATE de `auditoria` y `administradores`: bloqueado desde la API y auditado fuera de ella,
--     igual que 20261025180000 hizo con los catálogos. (Antes solo se les revocaba el privilegio.)
--     ⚠ `auditoria` ⊥ puede auditarse a sí misma en TRUNCATE (se borraría el rastro del propio
--     TRUNCATE): en ella un BEFORE rechaza desde la API y un AFTER deja el rastro en un registro
--     nuevo escrito DESPUÉS de vaciar.
--  3. Baja de usuario: `ON DELETE CASCADE` borra app_access y administradores sin dejar nada. Un
--     disparador BEFORE DELETE sobre auth.users (BEFORE y ⊥ AFTER: así las filas hijas todavía
--     existen y se pueden registrar; el RAISE o un rollback deshacen todo junto) deja en
--     `auditoria` la baja completa: id, email, quién, cuándo, accesos y si era administrador.
-- ============================================================

CREATE INDEX IF NOT EXISTS codigos_canjeados_vence_en_idx ON plataforma.codigos_canjeados (vence_en);

-- ── TRUNCATE ────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION plataforma._blindar_truncate()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF plataforma._desde_la_api() THEN
    RAISE EXCEPTION 'TRUNCATE de % ⊥ está permitido.', TG_TABLE_NAME USING ERRCODE = '42501';
  END IF;
  IF TG_WHEN = 'BEFORE' THEN
    -- administradores: se audita ANTES de vaciar (el rastro ⊥ depende de la tabla vaciada).
    PERFORM plataforma._auditar('sql_directo_' || TG_TABLE_NAME, NULL,
      jsonb_build_object('op', 'TRUNCATE', 'filas', (SELECT count(*) FROM plataforma.administradores)));
  ELSE
    -- auditoria: se registra DESPUÉS, ya vacía, para que el aviso sobreviva al TRUNCATE.
    PERFORM plataforma._auditar('sql_directo_auditoria', NULL, jsonb_build_object('op', 'TRUNCATE'));
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION plataforma._blindar_truncate() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS blindar_truncate ON plataforma.administradores;
CREATE TRIGGER blindar_truncate BEFORE TRUNCATE ON plataforma.administradores
  FOR EACH STATEMENT EXECUTE FUNCTION plataforma._blindar_truncate();

CREATE OR REPLACE FUNCTION plataforma._rechazar_truncate_desde_api()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF plataforma._desde_la_api() THEN
    RAISE EXCEPTION 'TRUNCATE de % ⊥ está permitido.', TG_TABLE_NAME USING ERRCODE = '42501';
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION plataforma._rechazar_truncate_desde_api() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS rechazar_truncate ON plataforma.auditoria;
CREATE TRIGGER rechazar_truncate BEFORE TRUNCATE ON plataforma.auditoria
  FOR EACH STATEMENT EXECUTE FUNCTION plataforma._rechazar_truncate_desde_api();

DROP TRIGGER IF EXISTS avisar_truncate ON plataforma.auditoria;
CREATE TRIGGER avisar_truncate AFTER TRUNCATE ON plataforma.auditoria
  FOR EACH STATEMENT EXECUTE FUNCTION plataforma._blindar_truncate();

-- ── Baja de usuario ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION plataforma._auditar_baja_usuario()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM plataforma._auditar('usuario_borrado', OLD.id, jsonb_build_object(
    'id', OLD.id,
    'email', OLD.email,
    'creado', OLD.created_at,
    'desde_la_api', plataforma._desde_la_api(),
    'era_administrador', EXISTS (SELECT 1 FROM plataforma.administradores WHERE user_id = OLD.id),
    'apps', coalesce((SELECT jsonb_agg(app ORDER BY app) FROM plataforma.app_access WHERE user_id = OLD.id AND revoked_at IS NULL), '[]')));
  RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION plataforma._auditar_baja_usuario() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS auditar_baja_usuario ON auth.users;
CREATE TRIGGER auditar_baja_usuario BEFORE DELETE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION plataforma._auditar_baja_usuario();

-- Post-check.
DO $$
BEGIN
  IF (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgname IN
      ('blindar_truncate', 'rechazar_truncate', 'avisar_truncate', 'auditar_baja_usuario')) <> 4 THEN
    RAISE EXCEPTION 'faltan disparadores de blindaje';
  END IF;
END $$;
