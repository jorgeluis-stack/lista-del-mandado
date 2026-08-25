import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import pg from 'pg';

dotenv.config();

const DEFAULT_IMG = "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&q=80";

const { Pool } = pg;
const connectionString = process.env.DATABASE_URL || process.env.SUPABASE_DATABASE_URL;
const PORT = process.env.PORT || 3000;

let pool = null;
if (connectionString && !connectionString.includes('[TU_PASSWORD_AQUI]')) {
  pool = new Pool({
    connectionString,
    ssl: connectionString.includes('supabase.co') ? { rejectUnauthorized: false } : false,
  });
  pool.on('error', (e) => console.error('[pg pool error]', e.message));
  console.log('[api] Pool PG configurado');
} else {
  console.warn('[api] DATABASE_URL no configurada - endpoints que requieren DB devolverán 503. Configura .env y reinicia.');
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Health
app.get('/health', (req, res) => res.json({ ok: true, db: !!pool, seed: '3|3|6|1 esperado' }));
app.get('/api/health', (req, res) => res.json({ ok: true, db: !!pool }));

function requireDb(req, res, next) {
  if (!pool) return res.status(503).json({ error: 'DB no configurada. Define DATABASE_URL en .env' });
  next();
}

// --- Regiones ---
app.get('/api/regiones', requireDb, async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT id, nombre, descripcion FROM regiones ORDER BY nombre');
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- Categorias ---
app.get('/api/categorias', requireDb, async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT id, nombre FROM categorias ORDER BY nombre');
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- Ingredientes ---
app.get('/api/ingredientes', requireDb, async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT id, nombre, es_autoctono FROM ingredientes ORDER BY nombre');
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- Recetas lista con filtros ---
app.get('/api/recetas', requireDb, async (req, res) => {
  const { region, categoria, search, dificultad } = req.query;
  let where = [];
  let params = [];
  let idx = 1;
  if (region) { where.push(`reg.nombre ILIKE $${idx++}`); params.push(region); }
  if (categoria) { where.push(`cat.nombre ILIKE $${idx++}`); params.push(categoria); }
  if (dificultad) { where.push(`r.dificultad = $${idx++}`); params.push(dificultad); }
  if (search) { where.push(`(r.titulo ILIKE $${idx} OR r.historia_origen ILIKE $${idx})`); params.push(`%${search}%`); idx++; }
  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const sql = `
    SELECT r.id, r.titulo, r.historia_origen, r.tiempo_preparacion_min, r.dificultad, r.creado_el, 
       COALESCE(NULLIF(r.imagen_url, ''), '${DEFAULT_IMG}') AS imagen_url, r.porciones, r.es_veg,
           reg.id as region_id, reg.nombre as region_nombre,
           cat.id as categoria_id, cat.nombre as categoria_nombre
    FROM recetas r
    LEFT JOIN regiones reg ON reg.id = r.region_id
    LEFT JOIN categorias cat ON cat.id = r.categoria_id
    ${whereSql}
    ORDER BY r.id DESC
  `;
  try {
    const { rows } = await pool.query(sql, params);
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- Admin: actualizar imagen de receta ---
app.patch('/api/recetas/:id/imagen', requireDb, async (req, res) => {
  const { id } = req.params;
  const { imagen_url } = req.body;
  if (!imagen_url) return res.status(400).json({ error: 'imagen_url requerida' });
  try {
    const { rows } = await pool.query('UPDATE recetas SET imagen_url = $1 WHERE id = $2 RETURNING id, titulo, imagen_url', [imagen_url, Number(id)]);
    if (!rows[0]) return res.status(404).json({ error: 'Receta no encontrada' });
    res.json(rows[0]);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- Receta detalle con ingredientes y pasos ---
app.get('/api/recetas/:id', requireDb, async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: 'id inválido' });
  try {
    const receta = await pool.query(`
      SELECT r.*, reg.nombre as region_nombre, reg.descripcion as region_descripcion, cat.nombre as categoria_nombre
      FROM recetas r LEFT JOIN regiones reg ON reg.id=r.region_id LEFT JOIN categorias cat ON cat.id=r.categoria_id WHERE r.id=$1
    `, [id]);
    if (!receta.rows[0]) return res.status(404).json({ error: 'Receta no encontrada' });
    const ingredientes = await pool.query(`
      SELECT i.id, i.nombre, i.es_autoctono, i.categoria, ri.cantidad, ri.unidad_medida, ri.notas
      FROM receta_ingredientes ri JOIN ingredientes i ON i.id=ri.ingrediente_id WHERE ri.receta_id=$1 ORDER BY i.nombre
    `, [id]);
    const pasos = await pool.query(`SELECT id, numero_paso, instruccion FROM pasos_preparacion WHERE receta_id=$1 ORDER BY numero_paso`, [id]);
    res.json({ ...receta.rows[0], ingredientes: ingredientes.rows, pasos: pasos.rows });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- Crear receta ---
app.post('/api/recetas', requireDb, async (req, res) => {
  const { titulo, historia_origen, tiempo_preparacion_min, dificultad, region_id, categoria_id, ingredientes, pasos } = req.body;
  if (!titulo) return res.status(400).json({ error: 'titulo requerido' });
  const allowed = ['Fácil','Intermedio','Avanzado','Tradicional/Complejo'];
  if (dificultad && !allowed.includes(dificultad)) return res.status(400).json({ error: `dificultad debe ser ${allowed.join(', ')}` });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO recetas (titulo, historia_origen, tiempo_preparacion_min, dificultad, region_id, categoria_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [titulo, historia_origen||null, tiempo_preparacion_min||null, dificultad||null, region_id||null, categoria_id||null]
    );
    const recetaId = rows[0].id;
    if (Array.isArray(ingredientes)) {
      for (const ing of ingredientes) {
        if (!ing.ingrediente_id) continue;
        await client.query(`INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,
          [recetaId, ing.ingrediente_id, ing.cantidad||null, ing.unidad_medida||null, ing.notas||null]);
      }
    }
    if (Array.isArray(pasos)) {
      for (let i=0;i<pasos.length;i++) {
        const p = pasos[i];
        const num = p.numero_paso || (i+1);
        await client.query(`INSERT INTO pasos_preparacion (receta_id, numero_paso, instruccion) VALUES ($1,$2,$3)`, [recetaId, num, p.instruccion]);
      }
    }
    await client.query('COMMIT');
    res.status(201).json(rows[0]);
  } catch (e) { await client.query('ROLLBACK'); res.status(500).json({ error: e.message }); }
  finally { client.release(); }
});

// --- Lista de compras: consolidación (core de la app) ---
// POST /api/lista  body: { items: [{ receta_id, porciones: 2, porciones_base: 2 }], extras: [{nombre,cantidad,unidad}] }
app.post('/api/lista', requireDb, async (req, res) => {
  const { items, extras } = req.body;
  if (!Array.isArray(items) || items.length===0) return res.status(400).json({ error: 'items requerido: [{receta_id, porciones}]' });
  try {
    const recetaIds = items.map(i=> Number(i.receta_id)).filter(Boolean);
    if (!recetaIds.length) return res.status(400).json({ error: 'receta_id inválidos' });
    // Traer ingredientes por receta
    const { rows } = await pool.query(`
      SELECT ri.receta_id, r.titulo as receta_titulo, i.id as ingrediente_id, i.nombre, i.es_autoctono, ri.cantidad as cantidad_base, ri.unidad_medida
      FROM receta_ingredientes ri
      JOIN ingredientes i ON i.id=ri.ingrediente_id
      JOIN recetas r ON r.id=ri.receta_id
      WHERE ri.receta_id = ANY($1)
    `, [recetaIds]);

    // Si alguna receta no tiene ingredientes mapeados (como Cochinita seed), devolver aviso pero no fallar
    // Mapa receta_id -> factor porciones
    const factorByReceta = new Map();
    for (const it of items) {
      const base = it.porciones_base || 2; // fallback si no se conoce
      const porciones = it.porciones || base;
      factorByReceta.set(Number(it.receta_id), porciones / base);
    }

    const map = new Map(); // key: nombre|unidad -> aggregated
    for (const row of rows) {
      const factor = factorByReceta.get(row.receta_id) || 1;
      const cantidad = Number(row.cantidad_base || 0) * factor;
      const key = `${row.nombre.toLowerCase()}|${row.unidad_medida||''}`;
      if (map.has(key)) {
        const e = map.get(key);
        e.cantidad += cantidad;
        e.origenes.push({ receta_id: row.receta_id, receta_titulo: row.receta_titulo, cantidad, unidad: row.unidad_medida, factor });
      } else {
        map.set(key, { ingrediente_id: row.ingrediente_id, nombre: row.nombre, es_autoctono: row.es_autoctono, cantidad, unidad_medida: row.unidad_medida, origenes: [{ receta_id: row.receta_id, receta_titulo: row.receta_titulo, cantidad, unidad: row.unidad_medida, factor }] });
      }
    }
    // extras manuales (como en app.js)
    if (Array.isArray(extras)) {
      for (const ex of extras) {
        const key = `${String(ex.nombre).toLowerCase()}|${ex.unidad||''}`;
        const cantidad = Number(ex.cantidad||0);
        if (map.has(key)) map.get(key).cantidad += cantidad;
        else map.set(key, { ingrediente_id: null, nombre: ex.nombre, es_autoctono: null, cantidad, unidad_medida: ex.unidad||null, origenes: [{ receta_id: null, receta_titulo: 'Extra manual', cantidad, unidad: ex.unidad||null }] });
      }
    }

    const consolidados = [...map.values()].sort((a,b)=> a.nombre.localeCompare(b.nombre));
    const total_ingredientes_unicos = consolidados.length;

    // Mensaje si Cochinita no tiene ingredientes aún (seed incompleto)
    let advertencia = null;
    if (rows.length===0) {
      advertencia = 'Las recetas solicitadas aún no tienen ingredientes mapeados en receta_ingredientes. Agrega ingredientes vía POST /api/recetas/:id/ingredientes.';
    }

    res.json({ items_recetas: items, total_ingredientes_unicos, consolidados, advertencia });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- Servir frontend estático ---
import path from 'path';
import { fileURLToPath } from 'url';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.join(__dirname, '..');
app.use(express.static(root));
app.get('/', (req,res)=> res.sendFile(path.join(root,'index.html')));

// Fallback SPA
app.use((req,res)=> {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'No encontrado' });
  res.sendFile(path.join(root,'index.html'));
});

app.listen(PORT, () => {
  console.log(`[api] Lista del Mandado API escuchando en http://localhost:${PORT}`);
  console.log(`[api] Health: http://localhost:${PORT}/health`);
  console.log(`[api] Recetas: http://localhost:${PORT}/api/recetas`);
  if (!pool) console.log(`[api] Configura DATABASE_URL en .env y reinicia para habilitar DB`);
});
