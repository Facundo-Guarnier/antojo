-- supabase/migrations-draft/plataforma_origenes_desde_apps.sql
-- ============================================================
-- Los orígenes que pueden pedirle sesión a Guarnold ID salen TAMBIÉN de `plataforma.apps`.
--
-- ## Por qué
--
-- Para que una app exista en el sistema ya hay que darla de alta en `plataforma.apps` (nombre,
-- URL, registro). Pedir además su origen en «Administración → Ajustes» era un segundo paso que
-- se olvida y deja la app sin poder entrar. Ahora: origen de cada `apps.url` ∪ los que se agreguen
-- a mano en Ajustes (`configuracion.origenes_apps`, para casos extra).
--
-- Solo cuenta una URL `https://<dominio>`: lo demás (http, IP, puerto raro) se ignora acá, igual
-- que lo valida `admin_configurar`.
-- ============================================================

CREATE OR REPLACE FUNCTION plataforma.config_publica()
RETURNS JSON
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT json_build_object(
    'origenes_apps',
    coalesce(
      (
        SELECT array_agg(DISTINCT o ORDER BY o)
        FROM (
          SELECT unnest(c.origenes_apps) AS o
          UNION
          SELECT lower(substring(a.url FROM '^(https://[A-Za-z0-9.-]+)'))
          FROM plataforma.apps a
          WHERE a.url ~* '^https://([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}(/.*)?$'
        ) t
        WHERE o IS NOT NULL
      ),
      '{}'
    ),
    'avisos_remitente', c.avisos_remitente
  )
  FROM plataforma.configuracion c
  WHERE c.id;
$$;

COMMENT ON FUNCTION plataforma.config_publica() IS
  'Lo que el servidor de Guarnold ID necesita ANTES de que haya usuario: orígenes permitidos (los de plataforma.apps + los de Ajustes) y remitente. ⊥ secreto.';
