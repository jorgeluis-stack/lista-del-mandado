#!/usr/bin/env node
/**
 * scripts/run-migration.js
 * Ejecuta supabase/migrations/001_initial_schema.sql directamente en Supabase/Postgres.
 *
 * Opción A (pg) - Recomendada:
 *   Requiere SUPABASE_DATABASE_URL o DATABASE_URL (Postgres connection string)
 *   Ej: postgresql://postgres:password@db.xxxxx.supabase.co:5432/postgres
 *
 * Opción B fallback (Supabase JS):
 *   Si no hay pg, usa SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY con RPC.
 *   (Requiere función exec_sql en Supabase o usa pg vía importación dinámica)
 *
 * Uso:
 *   npm install pg dotenv   # si no están
 *   node scripts/run-migration.js
 *   # o con env inline:
 *   $env:SUPABASE_DATABASE_URL="postgresql://..."; node scripts/run-migration.js
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const migrationPath = path.join(projectRoot, 'supabase', 'migrations', '001_initial_schema.sql');

// Cargar .env si existe (sin dependencia obligatoria)
try {
  const dotenvPath = path.join(projectRoot, '.env');
  if (fs.existsSync(dotenvPath)) {
    const envContent = fs.readFileSync(dotenvPath, 'utf8');
    for (const line of envContent.split('\n')) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      const key = m[1];
      let val = m[2].trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = val;
    }
    console.log(`[info] .env cargado desde ${dotenvPath}`);
  }
} catch (e) {
  // ignore
}

function getEnv(name, fallbackNames = []) {
  if (process.env[name]) return process.env[name];
  for (const alt of fallbackNames) if (process.env[alt]) return process.env[alt];
  return undefined;
}

async function runWithPg(connectionString, sql) {
  let pg;
  try {
    pg = await import('pg');
  } catch (e) {
    console.error('[error] Falta dependencia "pg". Instálala con: npm install pg');
    throw e;
  }
  const { Client } = pg.default || pg;
  const client = new Client({
    connectionString,
    ssl: connectionString.includes('supabase.co') ? { rejectUnauthorized: false } : undefined,
  });
  console.log('[info] Conectando a Postgres via pg...');
  await client.connect();
  try {
    console.log('[info] Ejecutando migración SQL...');
    await client.query(sql);
    console.log('[ok] Migración ejecutada correctamente.');

    // Verificación: consultas de prueba
    console.log('\n[verify] Ejecutando consultas de verificación...\n');

    const checks = [
      { label: 'Tablas creadas', sql: `SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('regiones','categorias','recetas','ingredientes','receta_ingredientes','pasos_preparacion') ORDER BY table_name;` },
      { label: 'Regiones seed (3)', sql: `SELECT id, nombre FROM regiones ORDER BY id;` },
      { label: 'Categorias seed (3)', sql: `SELECT id, nombre FROM categorias ORDER BY id;` },
      { label: 'Ingredientes seed (6)', sql: `SELECT id, nombre, es_autoctono FROM ingredientes ORDER BY id;` },
      { label: 'Receta Cochinita Pibil', sql: `SELECT r.id, r.titulo, r.tiempo_preparacion_min, r.dificultad, reg.nombre as region, cat.nombre as categoria FROM recetas r LEFT JOIN regiones reg ON reg.id=r.region_id LEFT JOIN categorias cat ON cat.id=r.categoria_id WHERE r.titulo='Cochinita Pibil Tradicional';` },
      { label: 'Conteo total', sql: `SELECT (SELECT count(*) FROM regiones) as regiones, (SELECT count(*) FROM categorias) as categorias, (SELECT count(*) FROM ingredientes) as ingredientes, (SELECT count(*) FROM recetas) as recetas;` },
    ];

    for (const c of checks) {
      const res = await client.query(c.sql);
      console.log(`--- ${c.label} ---`);
      if (res.rows.length === 0) console.log('(sin filas)');
      else console.table(res.rows);
    }

    console.log('\n[ok] Verificación completada. Si ves 3 regiones, 3 categorias, 6 ingredientes y 1 receta, todo OK.');
  } finally {
    await client.end();
    console.log('[info] Conexión cerrada.');
  }
}

async function runWithSupabaseRest(sql) {
  const url = getEnv('SUPABASE_URL');
  const key = getEnv('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) {
    console.error('[error] Faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY para fallback REST.');
    return false;
  }
  console.log('[warn] Intento fallback via Supabase REST (requiere función RPC exec_sql).');
  console.log('[hint] Recomendado: usa SUPABASE_DATABASE_URL con pg en su lugar.');
  // Intento dinámico con @supabase/supabase-js si está disponible
  let supabase;
  try {
    const mod = await import('@supabase/supabase-js');
    const createClient = mod.createClient;
    supabase = createClient(url, key);
  } catch (e) {
    console.error('[error] Falta @supabase/supabase-js. Instala: npm install @supabase/supabase-js');
    throw e;
  }

  // Supabase no permite ejecutar SQL arbitrario sin RPC. Intentamos llamar rpc('exec_sql')
  const { data, error } = await supabase.rpc('exec_sql', { sql_query: sql });
  if (error) {
    console.error('[error] RPC exec_sql falló. Asegúrate de haber creado la función en Supabase:');
    console.error(`
      CREATE OR REPLACE FUNCTION exec_sql(sql_query text)
      RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$
      BEGIN EXECUTE sql_query; END; $$;
    `);
    console.error('Error:', error);
    throw error;
  }
  console.log('[ok] SQL ejecutado via RPC:', data);

  // Verificación via REST
  const { data: regiones } = await supabase.from('regiones').select('*');
  const { data: categorias } = await supabase.from('categorias').select('*');
  const { data: ingredientes } = await supabase.from('ingredientes').select('*');
  const { data: recetas } = await supabase.from('recetas').select('*, regiones(nombre), categorias(nombre)');
  console.log('--- Regiones ---'); console.table(regiones);
  console.log('--- Categorias ---'); console.table(categorias);
  console.log('--- Ingredientes ---'); console.table(ingredientes);
  console.log('--- Recetas ---'); console.table(recetas);
  return true;
}

async function main() {
  console.log('=== Supabase Migration Runner ===');
  console.log(`Migration file: ${migrationPath}`);

  if (!fs.existsSync(migrationPath)) {
    console.error(`[error] No se encontró el archivo de migración en ${migrationPath}`);
    process.exit(1);
  }
  const sql = fs.readFileSync(migrationPath, 'utf8');
  console.log(`[info] SQL cargado (${sql.length} bytes)`);

  const dbUrl = getEnv('SUPABASE_DATABASE_URL', ['DATABASE_URL', 'POSTGRES_URL', 'Postgres_URL']);
  const supabaseUrl = getEnv('SUPABASE_URL');
  const supabaseKey = getEnv('SUPABASE_SERVICE_ROLE_KEY', ['SUPABASE_SERVICE_KEY']);

  console.log('\n[env check]');
  console.log(`  SUPABASE_DATABASE_URL: ${dbUrl ? '✓ presente (' + dbUrl.slice(0, 30) + '...)' : '✗ ausente'}`);
  console.log(`  SUPABASE_URL: ${supabaseUrl ? '✓ ' + supabaseUrl : '✗ ausente'}`);
  console.log(`  SUPABASE_SERVICE_ROLE_KEY: ${supabaseKey ? '✓ presente (***' + supabaseKey.slice(-6) + ')' : '✗ ausente'}`);

  if (dbUrl) {
    await runWithPg(dbUrl, sql);
    return;
  }

  if (supabaseUrl && supabaseKey) {
    const ok = await runWithSupabaseRest(sql);
    if (ok) return;
  }

  console.error(`
[error] No se encontraron credenciales suficientes para ejecutar la migración.

Necesitas UNA de estas opciones:

  OPCIÓN A (Recomendada - directa a Postgres):
    SUPABASE_DATABASE_URL="postgresql://postgres:[PASSWORD]@db.[PROJECT].supabase.co:5432/postgres"
    -> La encuentras en: Supabase Dashboard > Project Settings > Database > Connection string (URI)
    -> Usa la pestaña "Session mode" o "Transaction" si tu red lo requiere.

  OPCIÓN B (Supabase JS):
    SUPABASE_URL="https://[PROJECT].supabase.co"
    SUPABASE_SERVICE_ROLE_KEY="eyJ..."
    -> Dashboard > Project Settings > API

Cómo continuar:
  1. Crea un archivo .env en la raíz con una de las opciones, ej:
       SUPABASE_DATABASE_URL=postgresql://postgres:xxx@db.xxx.supabase.co:6543/postgres?sslmode=require
     o
       SUPABASE_URL=https://xxx.supabase.co
       SUPABASE_SERVICE_ROLE_KEY=eyJ...

  2. Ejecuta de nuevo: node scripts/run-migration.js

  3. Alternativa CLI (si tienes Supabase CLI vinculada):
       npx supabase link --project-ref [PROJECT_ID]
       npx supabase db push
       # o: psql "$SUPABASE_DATABASE_URL" -f supabase/migrations/001_initial_schema.sql
`);
  process.exit(1);
}

main().catch(e => {
  console.error('[fatal]', e);
  process.exit(1);
});
