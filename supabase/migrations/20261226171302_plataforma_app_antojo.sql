-- Alta de la app `antojo` (repo antojo): planificar comidas, registrar lo comido y ver cómo cae.
-- Sumar una app = una fila (ver 20261006222910_plataforma_apps_e_invitaciones.sql). Por invitación:
-- registra datos íntimos, así que el acceso se da desde la administración de la cuenta.
-- El esquema `antojo` lo crea el repo antojo en su propia migración.
INSERT INTO plataforma.apps (app, nombre, url, registro) VALUES
  ('antojo', 'Antojo', 'https://antojo.guarnold.com.ar', 'invitacion')
ON CONFLICT (app) DO NOTHING;
