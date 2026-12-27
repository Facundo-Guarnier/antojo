#!/usr/bin/env node
/**
 * probar-borrador.mjs — prueba un borrador de migración en una base descartable del server.
 *
 *   node tools/scripts/probar-borrador.mjs <desc> [--sql <archivo.sql>]
 *
 * Arma fuera del repo una carpeta temporal con su `supabase/` (las migraciones y el borrador como
 * `99999999999999_<desc>.sql`: sin prefijo numérico el CLI lo ignora), corre `supa db start` (base
 * nueva: aplica todo desde cero, sin datos), corre el `--sql` si se pidió y apaga con
 * `supa stop --no-backup`. No toca la base compartida ni promueve nada. 🔗 `MIGRATIONS.md`.
 */
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { comandoDocker, contenedorDb, ejecutarCli } from "./stack-local.mjs";

export const PROJECT_ID = "antojo-verif-borrador";
export const VERSION_BORRADOR = "99999999999999";
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** `major_version` del config.toml de guarnold-id, o null si no lo declara (default del CLI). */
export function majorVersionDe(toml) {
  return toml.match(/^\s*major_version\s*=\s*(\d+)/m)?.[1] ?? null;
}

export function configToml(majorVersion = null) {
  return [
    `project_id = "${PROJECT_ID}"`,
    "",
    "[db]",
    "port = 55995",
    "shadow_port = 55993",
    ...(majorVersion ? [`major_version = ${majorVersion}`] : []),
    "",
    "[db.seed]",
    "enabled = false",
    "",
  ].join("\n");
}

/** Escribe en `destino` el `supabase/` descartable. Devuelve el nombre que recibe el borrador. */
export function armarCarpeta(raiz, destino, desc, majorVersion = null) {
  if (!/^[a-z][a-z0-9_]*$/.test(desc)) {
    throw new Error(`«${desc}» no sirve como descripción: snake_case y empieza con letra.`);
  }
  const borrador = path.join(raiz, "supabase", "migrations-draft", `${desc}.sql`);
  if (!existsSync(borrador)) throw new Error(`no existe ${borrador}`);

  const salida = path.join(destino, "supabase", "migrations");
  mkdirSync(salida, { recursive: true });
  const origen = path.join(raiz, "supabase", "migrations");
  for (const archivo of readdirSync(origen).filter((f) => f.endsWith(".sql"))) {
    copyFileSync(path.join(origen, archivo), path.join(salida, archivo));
  }
  const nombre = `${VERSION_BORRADOR}_${desc}.sql`;
  copyFileSync(borrador, path.join(salida, nombre));
  writeFileSync(path.join(destino, "supabase", "config.toml"), configToml(majorVersion));
  return nombre;
}

function docker(args, opciones = {}) {
  const [cmd, a] = comandoDocker(args);
  return spawnSync(cmd, a, { encoding: "utf8", ...opciones });
}

/** Devuelve el código de salida. `raiz` se inyecta en los tests. */
export function main(argv, raiz = RAIZ) {
  const [desc, bandera, archivoSql] = argv;
  const usoMalo = bandera !== undefined && (bandera !== "--sql" || !archivoSql);
  if (!desc || usoMalo) {
    console.error("Uso: probar-borrador.mjs <desc> [--sql <archivo.sql>]");
    return 2;
  }
  // Se lee antes de arrancar nada: un path mal escrito no gasta un stack.
  const sql = archivoSql ? readFileSync(path.resolve(archivoSql)) : null;

  const idConfig = path.resolve(raiz, "..", "guarnold-id", "supabase", "config.toml");
  const major = existsSync(idConfig) ? majorVersionDe(readFileSync(idConfig, "utf8")) : null;
  const carpeta = mkdtempSync(path.join(tmpdir(), `${PROJECT_ID}-`));
  let arrancada = false;
  try {
    const nombre = armarCarpeta(raiz, carpeta, desc.replace(/\.sql$/, ""), major);
    const contenedor = contenedorDb(PROJECT_ID);
    const enCarpeta = { cwd: carpeta, stdio: "inherit" };

    // `supa status` elige el alias ssh y lo deja guardado: sin eso no hay cómo preguntarle a Docker.
    try {
      ejecutarCli(["status"], { cwd: carpeta, stdio: "ignore" });
    } catch {
      // Con la base apagada `status` sale con error, y es lo esperado.
    }
    const ps = docker(["ps", "--filter", `name=^${contenedor}$`, "--format", "{{.Names}}"]);
    if (ps.status !== 0) throw new Error(`no llego al Docker del server: ${ps.stderr ?? ""}`);
    if (ps.stdout.trim()) {
      throw new Error(`${contenedor} ya está prendido: hay otra prueba corriendo. No se toca.`);
    }

    // Un volumen que haya quedado haría que `db start` no reaplicara nada: se borra antes.
    try {
      ejecutarCli(["stop", "--no-backup"], { cwd: carpeta, stdio: "ignore" });
    } catch {
      // En un server donde nunca se probó no existe ni la carpeta del proyecto.
    }
    arrancada = true;
    ejecutarCli(["db", "start"], enCarpeta);
    console.log(`\n✓ ${nombre} aplicó sobre una base nueva.`);

    if (sql) {
      const r = docker(
        ["exec", "-i", contenedor, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-f", "-"],
        { input: sql, stdio: ["pipe", "inherit", "inherit"] },
      );
      if (r.status !== 0) throw new Error(`psql salió con ${r.status}`);
    }
    return 0;
  } catch (e) {
    console.error(`\n✖ ${e.message}`);
    return 1;
  } finally {
    if (arrancada) {
      try {
        ejecutarCli(["stop", "--no-backup"], { cwd: carpeta, stdio: "inherit" });
      } catch {
        console.error(
          `✖ no pude apagar ${PROJECT_ID}: corré \`supa stop --no-backup\` en ${carpeta}`,
        );
        arrancada = "quedo";
      }
    }
    if (arrancada !== "quedo") rmSync(carpeta, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
