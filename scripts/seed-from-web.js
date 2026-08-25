#!/usr/bin/env node
/**
 * scripts/seed-from-web.js
 * Scraping de recetas tradicionales mexicanas desde URLs públicas.
 * Extrae <script type="application/ld+json"> (schema.org/Recipe) con cheerio+axios,
 * transforma a nuestro esquema Supabase y hace upsert en:
 *   regiones, categorias, recetas, ingredientes, receta_ingredientes, pasos_preparacion
 *
 * Uso:
 *   node scripts/seed-from-web.js                         # usa URLs por defecto
 *   node scripts/seed-from-web.js --urls "https://www.kiwilimon.com/receta/... , https://www.mexicoenmicocina.com/..."
 *   node scripts/seed-from-web.js --dry-run               # solo extrae, no inserta
 *   node scripts/seed-from-web.js --limit 3
 *   node scripts/seed-from-web.js --sql-out supabase/migrations/003_seed_scraped.sql  # guarda SQL local sin DB
 *   node scripts/seed-from-web.js --json-out data/scraped.json                        # guarda JSON local
 *
 * Requiere .env con DATABASE_URL (pg) o SUPABASE_URL+SERVICE_ROLE_KEY (fallback) para inserción directa.
 * Sin DB, usa --sql-out para generar archivo SQL que puedes pegar en Supabase SQL Editor.
 */

import axios from 'axios';
import * as cheerio from 'cheerio';
import dotenv from 'dotenv';
import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ---------- Config URLs por defecto (tradicionales mexicanas, con ld+json) ----------
const DEFAULT_URLS = [
  // Kiwilimón - Mole Poblano (suele tener Recipe ld+json)
  'https://www.kiwilimon.com/receta/platos-fuertes/mole-poblano',
  // México en mi Cocina - Cochinita Pibil
  'https://www.mexicoenmicocina.com/cochinita-pibil/',
  // Kiwilimón - Enchiladas Verdes
  'https://www.kiwilimon.com/receta/botanas/enchiladas-verdes',
  // México en mi Cocina - Pozole Rojo
  'https://www.mexicoenmicocina.com/pozole-rojo-de-puerco/',
];

const args = process.argv.slice(2);
const getArg = (name, def=null) => {
  const idx = args.indexOf(name);
  if (idx !== -1 && args[idx+1] && !args[idx+1].startsWith('--')) return args[idx+1];
  if (args.includes(name)) return true;
  return def;
};
const dryRunFlag = args.includes('--dry-run');
const sqlOutPath = getArg('--sql-out', null);
const jsonOutPath = getArg('--json-out', null);
const limit = Number(getArg('--limit', 0)) || 0;
const urlsArg = getArg('--urls', null);
let URLS = urlsArg ? urlsArg.split(',').map(s=>s.trim()).filter(Boolean) : DEFAULT_URLS;
if (limit > 0) URLS = URLS.slice(0, limit);

// ---------- Helpers parsing ----------
function parseISO8601DurationToMin(iso) {
  if (!iso || typeof iso !== 'string') return null;
  // PT1H30M -> 90, PT45M ->45
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?/);
  if (!m) return null;
  const h = Number(m[1]||0);
  const min = Number(m[2]||0);
  return h*60 + min || null;
}

function parseIngredientString(raw) {
  // "1 kilogramo de carne de cerdo" -> { cantidad:1, unidad:"kilogramo", nombre:"carne de cerdo", notas:"" }
  // "2 tazas de harina" -> {cantidad:2, unidad:"tazas", nombre:"harina"}
  // Fallback simple: si no parsea, nombre=raw, cantidad=null
  const s = raw.trim();
  // unidades comunes MX (ordenadas por longitud desc para evitar prefijos: 'litro' antes que 'litros' deja 's')
  const unidades = ['kilogramos','kilogramo','kilos','kilo','kg','gramos','gramo','g','mililitros','mililitro','ml','litros','litro','l','tazas','taza','cucharadas','cucharada','cucharaditas','cucharadita','cdas','cda','cdta','pizcas','pizca','piezas','pieza','pzas','pza','manojo','ramo','dientes','diente','rebanadas','rebanada','latas','lata'];
  unidades.sort((a,b)=> b.length - a.length);
  const unitPattern = unidades.join('|');
  // regex: cantidad (número / fracción) + unidad opcional + "de" + nombre
  const re = new RegExp(`^\\s*([\\d\\/\\.\\,\\s¼½¾]+)\\s*(${unitPattern})?\\s*(?:de\\s+)?(.+)$`, 'i');
  const m = s.match(re);
  if (m) {
    let cantidadRaw = m[1].trim().replace(',', '.');
    // fracciones
    cantidadRaw = cantidadRaw.replace('¼','0.25').replace('½','0.5').replace('¾','0.75');
    // "1 1/2" -> 1.5
    let cantidad = null;
    if (cantidadRaw.includes('/')) {
      const parts = cantidadRaw.split(/\s+/);
      let sum = 0;
      for (const part of parts) {
        if (part.includes('/')) {
          const [a,b]=part.split('/').map(Number);
          if (b) sum += a/b;
        } else if (!isNaN(Number(part))) sum += Number(part);
      }
      cantidad = sum || null;
    } else {
      const n = Number(cantidadRaw);
      cantidad = isNaN(n) ? null : n;
    }
    const unidad = m[2] ? m[2].toLowerCase() : null;
    let nombre = m[3].trim();
    // limpiar notas entre paréntesis
    let notas = null;
    const paren = nombre.match(/\(([^)]+)\)/);
    if (paren) { notas = paren[1]; nombre = nombre.replace(paren[0],'').trim(); }
    // capitalizar nombre
    nombre = nombre.replace(/\s+/g,' ').trim();
    return { cantidad, unidad_medida: unidad, nombre, notas, raw };
  }
  return { cantidad: null, unidad_medida: null, nombre: s, notas: null, raw };
}

function extractRecipeFromLdJson($) {
  const scripts = $('script[type="application/ld+json"]');
  let recipes = [];
  scripts.each((_, el) => {
    const text = $(el).html();
    if (!text) return;
    try {
      const data = JSON.parse(text);
      const candidates = Array.isArray(data) ? data : [data];
      for (const item of candidates) {
        const graph = item['@graph'] ? item['@graph'] : [item];
        for (const node of graph) {
          const type = node['@type'];
          const isRecipe = type === 'Recipe' || (Array.isArray(type) && type.includes('Recipe'));
          if (isRecipe) recipes.push(node);
        }
      }
    } catch {}
  });
  return recipes;
}

function inferRegionFromText(text) {
  const t = (text||'').toLowerCase();
  if (t.includes('yucatán') || t.includes('yucateco') || t.includes('cochinita') || t.includes('pibil')) return 'Yucatán';
  if (t.includes('puebla') || t.includes('mole poblano') || t.includes('chile en nogada')) return 'Puebla';
  if (t.includes('oaxaca') || t.includes('mole negro') || t.includes('tlayuda')) return 'Oaxaca';
  if (t.includes('jalisco') || t.includes('birria') || t.includes('torta ahogada')) return 'Jalisco';
  if (t.includes('michoacán') || t.includes('carnitas') || t.includes('uchepo')) return 'Michoacán';
  return null;
}
function inferCategoria(titulo, rawCat) {
  const t = (titulo||'').toLowerCase();
  if (t.includes('mole')) return 'Moles';
  if (t.includes('taco') || t.includes('enchilada') || t.includes('quesadilla') || t.includes('sopa') || t.includes('pozole') || t.includes('tamale')) return 'Antojitos';
  return 'Platillos Fuertes';
}

function extractKiwilimonEmbedded(html, url) {
  // Kiwilimon no expone ld+json estático; los datos están en un JSON embebido con "recipe": { ingredients:[{text}], steps:[{text}], name, description, cooktime, portions, image }
  try {
    // Buscar el objeto recipe principal via regex de ingredients
    const ingMatch = html.match(/"ingredients"\s*:\s*\[([^\]]*?)\]/s);
    if (!ingMatch) return null;
    // Extraer todos los text de ingredientes
    const ingTexts = [];
    const ingRegex = /"text"\s*:\s*"([^"]+)"/g;
    // Aislar bloque ingredients completo (busca desde "ingredients":[ hasta siguiente "],")
    const ingBlockStart = html.indexOf('"ingredients":[');
    const ingBlockEnd = html.indexOf(']', ingBlockStart) + 1;
    // Pero hay nested arrays, mejor extraer via buscar patron "ingredients":[ ... ],"key"
    const ingSection = html.slice(ingBlockStart, html.indexOf('],"key"', ingBlockStart) + 5000);
    let m;
    const ingSectionFull = html.slice(ingBlockStart, ingBlockStart + 15000);
    while ((m = ingRegex.exec(ingSectionFull)) !== null) {
      ingTexts.push(m[1]);
      if (ingTexts.length > 50) break;
    }
    // Steps: extraer array JSON balanceado para evitar capturar ingredientes posteriores
    const steps = [];
    const stepsIdx = html.indexOf('"steps":[');
    if (stepsIdx !== -1) {
      const start = html.indexOf('[', stepsIdx);
      let depth = 0, end = -1;
      for (let i=start; i<html.length && i < start+50000; i++) {
        if (html[i]==='[') depth++;
        else if (html[i]===']') { depth--; if (depth===0) { end=i; break; } }
      }
      const stepsSection = end!==-1 ? html.slice(start, end+1) : html.slice(stepsIdx, stepsIdx+20000);
      const stepRegex = /"text"\s*:\s*"([^"]+)"/g;
      let sm;
      while ((sm = stepRegex.exec(stepsSection)) !== null) {
        if (sm[1].length > 20) steps.push(sm[1]);
        if (steps.length > 20) break;
      }
    }
    // Metadata: name, description, cooktime, portions
    const nameM = html.match(/"name"\s*:\s*"([^"]+)"\s*,\s*"nutrients"/);
    const titulo = nameM ? nameM[1] : (html.match(/<title>([^<]+)<\/title>/)?.[1]?.trim() || 'Receta Kiwilimon');
    const descM = html.match(/"description"\s*:\s*"([^"]+)"/);
    const descripcion = descM ? descM[1] : null;
    const cookM = html.match(/"cooktime"\s*:\s*(\d+)/);
    const portionsM = html.match(/"portions"\s*:\s*(\d+)/);
    const imageM = html.match(/"image"\s*:\s*"([^"]+\.jpg)"/);
    const tiempoMin = cookM ? Number(cookM[1]) : null;
    const porciones = portionsM ? Number(portionsM[1]) : null;
    const imagen = imageM ? `https://cdn7.kiwilimon.com/recetaimagen/${imageM[1]}` : null;

    // Validar que tenemos al menos ingredientes o pasos
    if (!ingTexts.length && !steps.length) return null;
    // Deduplicar y limpiar: los primeros ingTexts pueden incluir textos de comentarios, filtrar solo los que parecen ingredientes (contienen unidad o son cortos)
    // Para kiwilimon, los ingredientes verdaderos son los primeros ~10-25 con formato "4 kilos de pavo, ..."
    // Los steps son oraciones largas, distinguir por longitud >30
    const ingredientesRaw = ingTexts.slice(0, 30).filter(t => t.length < 120);
    // Pasos: los steps largos, tomar los últimos que son pasos (descartar ingredientes que se colaron)
    // Si steps contiene ingredientes cortos al inicio, filtrar
    const pasosRaw = steps.filter(s => s.length > 30).slice(0, 20);

    // Si pasosRaw vacío pero ingredientesRaw tiene, intentar extraer pasos via alternativa: buscar "presentation"
    if (!pasosRaw.length) {
      const presM = html.match(/"presentation"\s*:\s*"([^"]+)"/);
      if (presM) pasosRaw.push(presM[1]);
    }

    console.log(`[fallback] Kiwilimon embebido extraído: ${ingredientesRaw.length} ingredientes, ${pasosRaw.length} pasos`);
    return [{ titulo, descripcion, tiempoMin, imagen, porciones, ingredientesRaw, pasosRaw, raw: { source: 'kiwilimon-embedded' }, url }];
  } catch (e) {
    console.warn(`[fallback] Kiwilimon parse error: ${e.message}`);
    return null;
  }
}

async function fetchAndExtract(url) {
  console.log(`\n[fetch] ${url}`);
  let res;
  try {
    res = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'es-MX,es;q=0.9',
        'Accept-Encoding': 'gzip, deflate',
        'Referer': 'https://www.google.com/',
        'Cache-Control': 'no-cache',
      },
      timeout: 15000,
      maxRedirects: 3,
    });
  } catch (e) {
    // Reintento para mexicoenmicocina con headers alternativos
    if (e.response?.status === 403 && url.includes('mexicoenmicocina')) {
      console.warn(`[warn] 403 en ${url}, reintentando con headers alternativos...`);
      try {
        res = await axios.get(url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
            'Accept': 'text/html',
          },
          timeout: 15000,
        });
      } catch (e2) {
        throw new Error(`403 Cloudflare bloqueó ${url}. Prueba con otra URL (ej. kiwilimon) o usa --urls con sitio con ld+json público como https://www.recetasgratis.net) — ${e2.message}`);
      }
    } else throw e;
  }
  const $ = cheerio.load(res.data);
  const recipes = extractRecipeFromLdJson($);
  if (recipes.length) {
    return recipes.map(r => {
      const titulo = r.name || r.headline || 'Sin título';
      const descripcion = r.description || r.articleBody || null;
      const tiempoMin = parseISO8601DurationToMin(r.totalTime || r.cookTime || r.prepTime || null);
      const imagen = Array.isArray(r.image) ? r.image[0] : (typeof r.image === 'string' ? r.image : r.image?.url || null);
      const porciones = r.recipeYield ? Number(String(r.recipeYield).match(/\d+/)?.[0] || 0) || null : null;
      const ingredientesRaw = Array.isArray(r.recipeIngredient) ? r.recipeIngredient : [];
      let pasosRaw = [];
      if (Array.isArray(r.recipeInstructions)) {
        pasosRaw = r.recipeInstructions.map(s => typeof s === 'string' ? s : s.text || s.name || '').filter(Boolean);
      } else if (typeof r.recipeInstructions === 'string') pasosRaw = [r.recipeInstructions];
      return { titulo, descripcion, tiempoMin, imagen, porciones, ingredientesRaw, pasosRaw, raw: r, url };
    });
  }
  // Fallback kiwilimon embebido
  const kiwi = extractKiwilimonEmbedded(res.data, url);
  if (kiwi) return kiwi;

  console.warn(`[warn] No se encontró ld+json Recipe en ${url}. Intentando fallback meta...`);
  const title = $('h1').first().text().trim() || $('title').text().trim();
  if (title) {
    return [{ titulo: title, url, raw: null, ingredientesRaw: [], pasosRaw: [], _fallback:true }];
  }
  throw new Error('No Recipe ld+json encontrado');
}

// ---------- DB ----------
function getDbConfig() {
  const url = process.env.DATABASE_URL || process.env.SUPABASE_DATABASE_URL;
  const supaUrl = process.env.SUPABASE_URL;
  const supaKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
  return { url, supaUrl, supaKey };
}

async function insertWithPg(pool, data, url) {
  const { titulo, descripcion, tiempoMin, imagen, porciones, ingredientesRaw, pasosRaw } = data;
  const regionNombre = inferRegionFromText(`${titulo} ${descripcion} ${url}`);
  const categoriaNombre = inferCategoria(titulo);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // region
    let regionId = null;
    if (regionNombre) {
      const r = await client.query(`INSERT INTO regiones (nombre, descripcion) VALUES ($1,$2) ON CONFLICT (nombre) DO UPDATE SET nombre=EXCLUDED.nombre RETURNING id`, [regionNombre, `Región inferida de scraping ${url}`]);
      regionId = r.rows[0].id;
      // si fue DO UPDATE, igual devuelve id; si no, buscar
      if (!regionId) {
        const q = await client.query(`SELECT id FROM regiones WHERE nombre=$1`, [regionNombre]);
        regionId = q.rows[0]?.id || null;
      }
    }
    // categoria
    let categoriaId = null;
    {
      const c = await client.query(`INSERT INTO categorias (nombre) VALUES ($1) ON CONFLICT (nombre) DO UPDATE SET nombre=EXCLUDED.nombre RETURNING id`, [categoriaNombre]);
      categoriaId = c.rows[0].id;
      if (!categoriaId) {
        const q = await client.query(`SELECT id FROM categorias WHERE nombre=$1`, [categoriaNombre]);
        categoriaId = q.rows[0]?.id || null;
      }
    }

    // receta: upsert por titulo
    let recetaId;
    const existing = await client.query(`SELECT id FROM recetas WHERE titulo=$1`, [titulo]);
    if (existing.rows[0]) {
      recetaId = existing.rows[0].id;
      await client.query(`UPDATE recetas SET historia_origen=$2, tiempo_preparacion_min=COALESCE($3, tiempo_preparacion_min), dificultad=$4, region_id=COALESCE($5, region_id), categoria_id=COALESCE($6, categoria_id), imagen_url=COALESCE($7, imagen_url), porciones=COALESCE($8, porciones) WHERE id=$1`,
        [recetaId, descripcion, tiempoMin, 'Intermedio', regionId, categoriaId, imagen, porciones]);
      console.log(`[db] Receta existente actualizada id=${recetaId} "${titulo}"`);
    } else {
      const ins = await client.query(
        `INSERT INTO recetas (titulo, historia_origen, tiempo_preparacion_min, dificultad, region_id, categoria_id, imagen_url, porciones) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [titulo, descripcion, tiempoMin, 'Intermedio', regionId, categoriaId, imagen, porciones || 2]
      );
      recetaId = ins.rows[0].id;
      console.log(`[db] Receta insertada id=${recetaId} "${titulo}"`);
    }

    // ingredientes
    let countIng = 0;
    for (const raw of ingredientesRaw) {
      const parsed = parseIngredientString(raw);
      const nombreNorm = parsed.nombre.charAt(0).toUpperCase() + parsed.nombre.slice(1);
      // upsert ingrediente por nombre
      let ingId;
      const ei = await client.query(`SELECT id FROM ingredientes WHERE nombre=$1`, [nombreNorm]);
      if (ei.rows[0]) ingId = ei.rows[0].id;
      else {
        const ii = await client.query(`INSERT INTO ingredientes (nombre, es_autoctono) VALUES ($1, $2) ON CONFLICT (nombre) DO NOTHING RETURNING id`, [nombreNorm, true]);
        // algunas pg versiones no devuelven con ON CONFLICT DO NOTHING, hacer select de nuevo
        if (ii.rows[0]) ingId = ii.rows[0].id;
        else {
          const q2 = await client.query(`SELECT id FROM ingredientes WHERE nombre=$1`, [nombreNorm]);
          ingId = q2.rows[0].id;
        }
      }
      await client.query(`INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,
        [recetaId, ingId, parsed.cantidad, parsed.unidad_medida, parsed.notas || raw]);
      countIng++;
    }

    // pasos
    await client.query(`DELETE FROM pasos_preparacion WHERE receta_id=$1`, [recetaId]);
    for (let i=0;i<pasosRaw.length;i++) {
      await client.query(`INSERT INTO pasos_preparacion (receta_id, numero_paso, instruccion) VALUES ($1,$2,$3)`, [recetaId, i+1, pasosRaw[i]]);
    }

    await client.query('COMMIT');
    return { recetaId, titulo, countIng, pasos: pasosRaw.length, regionNombre, categoriaNombre };
  } catch (e) { await client.query('ROLLBACK'); throw e; }
  finally { client.release(); }
}

async function insertWithSupabase(supaUrl, supaKey, data, url) {
  const { createClient } = await import('@supabase/supabase-js');
  const supa = createClient(supaUrl, supaKey);
  const { titulo, descripcion, tiempoMin, imagen, porciones, ingredientesRaw, pasosRaw } = data;
  const regionNombre = inferRegionFromText(`${titulo} ${descripcion} ${url}`);
  const categoriaNombre = inferCategoria(titulo);

  let regionId = null;
  if (regionNombre) {
    const { data: r } = await supa.from('regiones').upsert({ nombre: regionNombre, descripcion: `Scraping ${url}` }, { onConflict: 'nombre' }).select().single();
    regionId = r?.id || (await supa.from('regiones').select('id').eq('nombre', regionNombre).single()).data?.id || null;
  }
  const { data: c } = await supa.from('categorias').upsert({ nombre: categoriaNombre }, { onConflict: 'nombre' }).select().single();
  let categoriaId = c?.id || (await supa.from('categorias').select('id').eq('nombre', categoriaNombre).single()).data?.id || null;

  let recetaId;
  const { data: ex } = await supa.from('recetas').select('id').eq('titulo', titulo).maybeSingle();
  if (ex) {
    recetaId = ex.id;
    await supa.from('recetas').update({ historia_origen: descripcion, tiempo_preparacion_min: tiempoMin, dificultad: 'Intermedio', region_id: regionId, categoria_id: categoriaId, imagen_url: imagen, porciones: porciones||2 }).eq('id', recetaId);
  } else {
    const { data: ins, error } = await supa.from('recetas').insert({ titulo, historia_origen: descripcion, tiempo_preparacion_min: tiempoMin, dificultad: 'Intermedio', region_id: regionId, categoria_id: categoriaId, imagen_url: imagen, porciones: porciones||2 }).select().single();
    if (error) throw error;
    recetaId = ins.id;
  }
  for (const raw of ingredientesRaw) {
    const p = parseIngredientString(raw);
    const nombreNorm = p.nombre.charAt(0).toUpperCase() + p.nombre.slice(1);
    let ingId;
    const { data: ei } = await supa.from('ingredientes').select('id').eq('nombre', nombreNorm).maybeSingle();
    if (ei) ingId = ei.id;
    else {
      const { data: ni } = await supa.from('ingredientes').insert({ nombre: nombreNorm, es_autoctono: true }).select().single();
      ingId = ni.id;
    }
    await supa.from('receta_ingredientes').upsert({ receta_id: recetaId, ingrediente_id: ingId, cantidad: p.cantidad, unidad_medida: p.unidad_medida, notas: p.notas || raw }, { onConflict: 'receta_id,ingrediente_id' });
  }
  await supa.from('pasos_preparacion').delete().eq('receta_id', recetaId);
  for (let i=0;i<pasosRaw.length;i++) {
    await supa.from('pasos_preparacion').insert({ receta_id: recetaId, numero_paso: i+1, instruccion: pasosRaw[i] });
  }
  return { recetaId, titulo, countIng: ingredientesRaw.length, pasos: pasosRaw.length, regionNombre, categoriaNombre };
}

function escapeSql(s) { return String(s).replace(/'/g, "''"); }
function sqlValue(v) {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  return `'${escapeSql(v)}'`;
}

function generateSqlForRecipes(recipes) {
  // Genera SQL idempotente usando ON CONFLICT DO NOTHING y subselects por nombre/titulo
  let out = `-- Generado automáticamente por scripts/seed-from-web.js\n`;
  out += `-- ${new Date().toISOString()} — ${recipes.length} receta(s) desde scraping ld+json / kiwilimon embebido\n`;
  out += `-- Ejecuta en Supabase SQL Editor (no necesita .env)\n\n`;
  for (const r of recipes) {
    const region = inferRegionFromText(`${r.titulo} ${r.descripcion} ${r.url}`);
    const cat = inferCategoria(r.titulo);
    const tituloEsc = escapeSql(r.titulo);
    const descEsc = r.descripcion ? escapeSql(r.descripcion.slice(0, 2000)) : null;
    const tiempo = r.tiempoMin || 'NULL';
    const porciones = r.porciones || 2;
    const imagenEsc = r.imagen ? escapeSql(r.imagen) : null;

    out += `-- ===== ${r.titulo} (${r.url}) =====\n`;
    if (region) {
      out += `INSERT INTO regiones (nombre, descripcion) VALUES ('${escapeSql(region)}', 'Región inferida scraping') ON CONFLICT (nombre) DO NOTHING;\n`;
    }
    out += `INSERT INTO categorias (nombre) VALUES ('${escapeSql(cat)}') ON CONFLICT (nombre) DO NOTHING;\n`;

    // Receta upsert por titulo (usamos ON CONFLICT DO NOTHING + UPDATE si existe)
    out += `INSERT INTO recetas (titulo, historia_origen, tiempo_preparacion_min, dificultad, region_id, categoria_id, imagen_url, porciones) \n`;
    out += `SELECT '${tituloEsc}', ${descEsc ? `'${descEsc}'` : 'NULL'}, ${tiempo}, 'Intermedio', \n`;
    out += `  ${region ? `(SELECT id FROM regiones WHERE nombre='${escapeSql(region)}' LIMIT 1)` : 'NULL'},\n`;
    out += `  (SELECT id FROM categorias WHERE nombre='${escapeSql(cat)}' LIMIT 1),\n`;
    out += `  ${imagenEsc ? `'${imagenEsc}'` : 'NULL'}, ${porciones}\n`;
    out += `WHERE NOT EXISTS (SELECT 1 FROM recetas WHERE titulo='${tituloEsc}');\n`;
    // si ya existe, actualiza metadatos
    out += `UPDATE recetas SET historia_origen=COALESCE('${descEsc || ''}', historia_origen), tiempo_preparacion_min=COALESCE(${tiempo==='NULL' ? 'NULL' : tiempo}, tiempo_preparacion_min), imagen_url=COALESCE(${imagenEsc ? `'${imagenEsc}'` : 'NULL'}, imagen_url) WHERE titulo='${tituloEsc}';\n\n`;

    // Ingredientes
    for (const raw of r.ingredientesRaw) {
      const p = parseIngredientString(raw);
      const nombreNorm = p.nombre.charAt(0).toUpperCase() + p.nombre.slice(1);
      const nombreEsc = escapeSql(nombreNorm);
      const cantidadSql = p.cantidad !== null ? String(p.cantidad) : 'NULL';
      const unidadSql = p.unidad_medida ? `'${escapeSql(p.unidad_medida)}'` : 'NULL';
      const notasEsc = p.notas ? `'${escapeSql(p.notas)}'` : `'${escapeSql(raw.slice(0,500))}'`;
      out += `INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('${nombreEsc}', TRUE) ON CONFLICT (nombre) DO NOTHING;\n`;
      out += `INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)\n`;
      out += `SELECT (SELECT id FROM recetas WHERE titulo='${tituloEsc}'), (SELECT id FROM ingredientes WHERE nombre='${nombreEsc}'), ${cantidadSql}, ${unidadSql}, ${notasEsc}\n`;
      out += `ON CONFLICT DO NOTHING;\n`;
    }
    out += `\n`;
    // Pasos
    if (r.pasosRaw.length) {
      out += `DELETE FROM pasos_preparacion WHERE receta_id=(SELECT id FROM recetas WHERE titulo='${tituloEsc}');\n`;
      for (let i=0;i<r.pasosRaw.length;i++) {
        const pasoEsc = escapeSql(r.pasosRaw[i].replace(/\s+/g,' ').trim().slice(0,2000));
        out += `INSERT INTO pasos_preparacion (receta_id, numero_paso, instruccion) SELECT (SELECT id FROM recetas WHERE titulo='${tituloEsc}'), ${i+1}, '${pasoEsc}';\n`;
      }
    }
    out += `\n`;
  }
  return out;
}

// ---------- Main ----------
async function main() {
  console.log('=== Seed from Web (cheerio+axios + ld+json) ===');
  console.log(`URLs: ${URLS.length} ${dryRunFlag ? '(dry-run)' : ''} ${sqlOutPath ? `→ sql-out: ${sqlOutPath}` : ''} ${jsonOutPath ? `→ json-out: ${jsonOutPath}` : ''}`);
  URLS.forEach((u,i)=> console.log(` ${i+1}. ${u}`));

  const { url: dbUrl, supaUrl, supaKey } = getDbConfig();
  const hasDb = dbUrl && !dbUrl.includes('[TU_PASSWORD_AQUI]');
  const hasSupa = supaUrl && supaKey && !supaKey.includes('[TU_');
  const willInsert = !dryRunFlag && (hasDb || hasSupa) && !sqlOutPath;
  console.log(`\n[env] DATABASE_URL: ${hasDb ? '✓' : '✗ (dry-run)'}, SUPABASE: ${hasSupa ? '✓' : '✗'}`);
  if (dryRunFlag) console.log('[mode] dry-run forzado — solo extracción');
  if (sqlOutPath) console.log(`[mode] Generación SQL local → ${sqlOutPath} (no requiere DB, luego pegas en Supabase SQL Editor)`);
  if (!willInsert && !sqlOutPath) console.log('[mode] dry-run (sin DB) — configura .env para insertar o usa --sql-out');

  let pool = null;
  if (hasDb && !dryRunFlag && !sqlOutPath) {
    pool = new pg.Pool({ connectionString: dbUrl, ssl: dbUrl.includes('supabase.co') ? { rejectUnauthorized: false } : false });
  }

  let totalOk = 0, totalFail = 0;
  const allExtracted = [];
  for (const url of URLS) {
    try {
      const recipes = await fetchAndExtract(url);
      console.log(`[ok] ${recipes.length} receta(s) ld+json en ${url}`);
      for (const r of recipes) {
        console.log(`\n-- ${r.titulo} --`);
        console.log(`  descripcion: ${(r.descripcion||'').slice(0,120)}...`);
        console.log(`  tiempo: ${r.tiempoMin ?? '?'} min, porciones: ${r.porciones ?? '?'}, imagen: ${r.imagen ? 'sí' : 'no'}`);
        console.log(`  ingredientes: ${r.ingredientesRaw.length}, pasos: ${r.pasosRaw.length}`);
        if (r.ingredientesRaw.length) console.log(`   ej: ${r.ingredientesRaw.slice(0,2).join(' | ')}`);
        if (r.pasosRaw.length) console.log(`   paso1: ${r.pasosRaw[0].slice(0,100)}...`);

        allExtracted.push(r);
        if (sqlOutPath || jsonOutPath) continue;
        if (!willInsert) continue;
        const result = pool
          ? await insertWithPg(pool, r, url)
          : await insertWithSupabase(supaUrl, supaKey, r, url);
        console.log(`[insert] ${result.titulo} -> receta_id=${result.recetaId} ing=${result.countIng} pasos=${result.pasos} region=${result.regionNombre} cat=${result.categoriaNombre}`);
        totalOk++;
      }
    } catch (e) {
      console.error(`[fail] ${url} -> ${e.message}`);
      if (e.response) console.error(`  status: ${e.response.status}`);
      totalFail++;
    }
    await new Promise(r=>setTimeout(r, 800));
  }

  // Guardar local sin DB
  if (sqlOutPath && allExtracted.length) {
    const sql = generateSqlForRecipes(allExtracted);
    const outPath = path.resolve(sqlOutPath);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, sql, 'utf8');
    console.log(`\n[sql-out] Guardado ${allExtracted.length} receta(s) → ${outPath} (${sql.length} bytes)`);
    console.log(`[sql-out] Pega el contenido en Supabase SQL Editor > New query > Run`);
  }
  if (jsonOutPath && allExtracted.length) {
    const outPath = path.resolve(jsonOutPath);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(allExtracted, null, 2), 'utf8');
    console.log(`[json-out] Guardado → ${outPath}`);
  }

  if (pool) await pool.end();
  console.log(`\n=== Resumen: ${totalOk} insertadas, ${totalFail} fallidas, ${URLS.length} URLs, ${allExtracted.length} extraídas ===`);
  if (!willInsert && !sqlOutPath) console.log('Para insertar real: configura DATABASE_URL en .env y ejecuta sin --dry-run, o usa --sql-out para generar SQL local');
}

main().catch(e=> { console.error('[fatal]', e); process.exit(1); });
