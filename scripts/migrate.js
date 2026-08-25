#!/usr/bin/env node
/**
 * scripts/migrate.js
 * Lee DATABASE_URL desde .env (dotenv) y ejecuta supabase/migrations/001_initial_schema.sql via pg.
 * Uso seguro: coloca tu password real en .env solo localmente y ejecuta `npm run migrate`.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import pg from 'pg';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const migrationPath = path.join(projectRoot, 'supabase', 'migrations', '001_initial_schema.sql');

// Cargar .env
dotenv.config({ path: path.join(projectRoot, '.env') });

const connectionString = process.env.DATABASE_URL || process.env.SUPABASE_DATABASE_URL;

if (!connectionString || connectionString.includes('[TU_PASSWORD_AQUI]') || connectionString.includes('tu_host_de_supabase')) {
  console.error(`
[error] DATABASE_URL no configurada o aún con placeholder.

  1. Abre .env en la raíz del proyecto:
     C:\\Users\\JORGE_LUIS\\Documents\\Proyectos\\Lista del Mandado\\.env

  2. Reemplaza:
     DATABASE_URL=postgresql://postgres:[TU_PASSWORD_AQUI]@tu_host_de_supabase:5432/postgres
     por tu cadena real de Supabase, ej:
     DATABASE_URL=postgresql://postgres:MiPassword123@db.abcdefghijk.supabase.co:5432/postgres
     (Supabase Dashboard > Project Settings > Database > Connection string > URI)

  3. Opcionalmente completa:
     SUPABASE_URL=https://abcdefghijk.supabase.co
     SUPABASE_ANON_KEY=eyJhbGci...

  4. Ejecuta de nuevo: npm run migrate  (o node scripts/migrate.js)
`);
  process.exit(1);
}

if (!fs.existsSync(migrationPath)) {
  console.error(`[error] No se encontró ${migrationPath}`);
  process.exit(1);
}

const sql = fs.readFileSync(migrationPath, 'utf8');
console.log(`[info] SQL cargado (${sql.length} bytes) desde ${migrationPath}`);
console.log(`[info] Conectando a Postgres...`);

const { Client } = pg;
const client = new Client({
  connectionString,
  ssl: connectionString.includes('supabase.co') ? { rejectUnauthorized: false } : undefined,
});

try {
  await client.connect();
  console.log('[info] Ejecutando migración...');
  await client.query(sql);
  console.log('[ok] Migración ejecutada correctamente.');

  console.log('\n[verify] Consultas de verificación...\n');
  const checks = [
    { label: 'Tablas (6 esperadas)', sql: `SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('regiones','categorias','recetas','ingredientes','receta_ingredientes','pasos_preparacion') ORDER BY table_name;` },
    { label: 'Regiones (3)', sql: `SELECT id, nombre FROM regiones ORDER BY id;` },
    { label: 'Categorias (3)', sql: `SELECT id, nombre FROM categorias ORDER BY id;` },
    { label: 'Ingredientes (6)', sql: `SELECT id, nombre, es_autoctono FROM ingredientes ORDER BY id;` },
    { label: 'Receta Cochinita Pibil', sql: `SELECT r.id, r.titulo, r.tiempo_preparacion_min, r.dificultad, reg.nombre as region, cat.nombre as categoria FROM recetas r LEFT JOIN regiones reg ON reg.id=r.region_id LEFT JOIN categorias cat ON cat.id=r.categoria_id WHERE r.titulo='Cochinita Pibil Tradicional';` },
    { label: 'Conteo total', sql: `SELECT (SELECT count(*) FROM regiones) as regiones, (SELECT count(*) FROM categorias) as categorias, (SELECT count(*) FROM ingredientes) as ingredientes, (SELECT count(*) FROM recetas) as recetas;` },
  ];
  for (const c of checks) {
    const res = await client.query(c.sql);
    console.log(`--- ${c.label} ---`);
    if (res.rows.length === 0) console.log('(sin filas)');
    else console.table(res.rows);
  }
  console.log('\n[ok] Verificación completada.');
} catch (e) {
  console.error('[fatal] Error ejecutando migración:', e.message);
  console.error(e);
  process.exit(1);
} finally {
  await client.end();
  console.log('[info] Conexión cerrada.');
}
