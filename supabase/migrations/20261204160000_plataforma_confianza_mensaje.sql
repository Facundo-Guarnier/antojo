-- ============================================================
-- «Dejar de confiar»: el mensaje que ve el usuario, en castellano llano (tarea #348, revisión final).
--
-- `dejar_de_confiar` avisa con HINT = 'cuenta' cuando el dispositivo ya no está en la lista, y
-- `cuenta` muestra ese texto TAL CUAL en pantalla. Decía «ya ⊥ está»: «⊥» es la abreviatura de «no»
-- de los comentarios del repo y ⊥ va en un texto para personas. Solo cambia el texto; la lógica es
-- la de 20261203180000.
-- ============================================================

CREATE OR REPLACE FUNCTION plataforma.dejar_de_confiar(p_sesion UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_actual UUID := nullif((SELECT auth.jwt()) ->> 'session_id', '')::UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sin sesión.' USING ERRCODE = '42501';
  END IF;
  DELETE FROM plataforma.dispositivos_confiables
  WHERE session_id = p_sesion AND user_id = v_uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ese dispositivo ya no está en la lista.' USING ERRCODE = '22023', HINT = 'cuenta';
  END IF;
  IF p_sesion IS DISTINCT FROM v_actual THEN
    DELETE FROM auth.sessions WHERE id = p_sesion AND user_id = v_uid;
  END IF;
END;
$$;
