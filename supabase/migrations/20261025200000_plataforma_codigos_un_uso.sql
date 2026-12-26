-- ============================================================
-- Códigos de autorización de UN solo uso (auditoría del ecosistema 2026-10-25, H8).
--
-- El código OAuth del MCP y el de las apps nativas son sin estado (cifrados, 60 s): el servidor ⊥ podía
-- invalidarlos tras el canje, y dentro de su vida se podían canjear dos veces (dos PAT del MCP, o dos
-- sesiones de la app). Ahora el servidor anota la huella del código (SHA-256, ⊥ el código) al canjear y
-- la base rechaza la segunda vez. Lo llama el servidor con el pase del USUARIO (⊥ hay service_role).
-- ============================================================

CREATE TABLE IF NOT EXISTS plataforma.codigos_canjeados (
  huella TEXT PRIMARY KEY CHECK (huella ~ '^[A-Za-z0-9_-]{43}$'),
  user_id UUID NOT NULL,
  vence_en TIMESTAMPTZ NOT NULL,
  canjeado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE plataforma.codigos_canjeados IS
  'Huellas de códigos de autorización ya canjeados (H8). Solo se escribe por canjear_codigo(); se purga sola.';
ALTER TABLE plataforma.codigos_canjeados ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE plataforma.codigos_canjeados FROM PUBLIC, anon, authenticated;

-- true = primer canje (seguir); false = ya se canjeó (rechazar).
CREATE OR REPLACE FUNCTION plataforma.canjear_codigo(p_huella TEXT, p_vence BIGINT)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sin sesión.' USING ERRCODE = '42501';
  END IF;
  IF p_huella IS NULL OR p_huella !~ '^[A-Za-z0-9_-]{43}$' OR p_vence IS NULL THEN
    RAISE EXCEPTION 'Huella inválida.' USING ERRCODE = '22023';
  END IF;
  -- La fila tiene que durar MÁS que el código: se purga recién 5 min después de que venció (el
  -- servidor ya rechaza un código vencido). Tope de 10 min por si llega un vencimiento absurdo.
  DELETE FROM plataforma.codigos_canjeados WHERE vence_en < now() - interval '5 minutes';
  INSERT INTO plataforma.codigos_canjeados (huella, user_id, vence_en)
  VALUES (p_huella, v_uid, least(to_timestamp(p_vence), now() + interval '10 minutes'))
  ON CONFLICT (huella) DO NOTHING;
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION plataforma.canjear_codigo(TEXT, BIGINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION plataforma.canjear_codigo(TEXT, BIGINT) TO authenticated;

NOTIFY pgrst, 'reload schema';
