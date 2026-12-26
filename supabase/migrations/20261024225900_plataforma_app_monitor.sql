-- Alta de la app `monitor` (repo guarnold-monitor): cuotas de Netlify/Supabase/GitHub + métricas de la PC.
-- Sumar una app = una fila (ver 20261006222910_plataforma_apps_e_invitaciones.sql). Por invitación:
-- es de uso personal del owner, que se da el acceso desde la administración de la cuenta.
-- El esquema `monitor` lo crea el repo guarnold-monitor en su propia migración (20261024230000).
INSERT INTO plataforma.apps (app, nombre, url, registro) VALUES
  ('monitor', 'Monitor', 'https://monitor.guarnold.com.ar', 'invitacion')
ON CONFLICT (app) DO NOTHING;
