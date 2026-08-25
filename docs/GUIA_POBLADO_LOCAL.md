# Guía segura — Poblar Supabase localmente (Plan 1)

No compartas tu password en este chat. Todo se ejecuta en tu PowerShell local.

## 1) Verifica 001 y ejecuta 002 en SQL Editor
1. Supabase Dashboard > SQL Editor > New query
2. Pega `supabase/migrations/001_initial_schema.sql` > Run (ya hiciste, debe dar 3|3|6|1)
3. Pega `supabase/migrations/002_api_extensions.sql` > Run
   - Añade columnas `recetas.imagen_url/porciones/es_veg`, `ingredientes.categoria`
   - Inserta 6 filas `receta_ingredientes` + 3 `pasos_preparacion` para Cochinita
   - Activa RLS `allow_read_*` para que la app pueda leer
   - Verifica:
     ```sql
     SELECT count(*) FROM receta_ingredientes; -- 6
     SELECT count(*) FROM pasos_preparacion; -- 3
     SELECT * FROM recetas WHERE titulo='Cochinita Pibil Tradicional';
     ```

## 2) Configura .env LOCAL (no se sube a git)
```powershell
notepad .env
# Pega tu cadena real (Dashboard > Project Settings > Database > Connection string > URI)
# Ejemplo:
DATABASE_URL=postgresql://postgres:TU_PASSWORD_REAL@db.TU_REF.supabase.co:5432/postgres
SUPABASE_URL=https://TU_REF.supabase.co
SUPABASE_ANON_KEY=eyJhbGci... # anon public (segura para frontend)
# SUPABASE_SERVICE_ROLE_KEY solo si prefieres usar fallback supabase-js (no necesario si usas DATABASE_URL)
PORT=3000
```
`.env` ya está en `.gitignore` (verificado).

## 3) Prueba extracción sin insertar (dry-run)
```powershell
npm run seed:web:dry -- --limit 1
# Esperado: [fallback] Kiwilimon 25 ing, 14 pasos → Mole Poblano 30min porciones 10
npm run seed:web:dry -- --limit 3
# Debe extraer Mole Poblano + Enchiladas Verdes (kiwilimon vía fallback embebido), mexicoenmicocina 403 → aviso
```

## 4) Inserción real (requiere DB)
```powershell
npm run seed:web -- --limit 2
# Si tienes mexicoenmicocina bloqueado (403 Cloudflare), usa solo kiwilimon:
npm run seed:web -- --urls "https://www.kiwilimon.com/receta/pollo-y-carne/mole-poblano,https://www.kiwilimon.com/receta/botanas/enchiladas-verdes"

# Con más URLs (ld+json puro si encuentras):
npm run seed:web -- --urls "https://www.kiwilimon.com/receta/pollo-y-carne/mole-poblano,https://www.recetasgratis.net/receta-de-mole-poblano-74980.html"
```
Salida esperada con DB:
```
[insert] Mole Poblano -> receta_id=2 ing=25 pasos=14 region=Puebla cat=Moles
[insert] Enchiladas Verdes -> receta_id=3 ing=28 pasos=14 region=Puebla cat=Antojitos
=== Resumen: 2 insertadas, 1 fallidas ===
```

## 5) Verifica en Supabase
```sql
SELECT titulo, region_id, categoria_id, tiempo_preparacion_min FROM recetas ORDER BY id;
SELECT r.titulo, count(ri.*) ing, count(p.*) pasos FROM recetas r LEFT JOIN receta_ingredientes ri ON ri.receta_id=r.id LEFT JOIN pasos_preparacion p ON p.receta_id=r.id GROUP BY r.id;
-- Recetas: Cochinita + Mole + Enchiladas
```

## 6) Ver en tu app
```powershell
npm run api
# Abre http://localhost:3000
# PLATILLOS ahora muestra +2 recetas de Supabase (id 10001+), con badge y ingredientes reales
# /api/recetas → JSON, /api/recetas/2 → detalle con ingredientes/pasos
# /api/lista (POST) → consolida ingredientes para tu lista de compras
```
Modo estático sin `npm run api`: edita `index.html` líneas 242-244:
```js
window.__SUPABASE_URL="https://TU_REF.supabase.co"
window.__SUPABASE_ANON_KEY="eyJ..."
```
y abre `index.html` con Live Server. `app.js:44 loadSupabaseDishes()` hará `fetch` directo a `SUPABASE_URL/rest/v1/recetas` (RLS de 002 permite anon SELECT).

## 7) Rotación opcional
Si usaste password temporal, Dashboard > Database > Reset password y actualiza `.env` local.

---
Script: `scripts/seed-from-web.js` (cheerio+axios, extrae `ld+json` + fallback kiwilimon `data.recipe` JSON, mapea `parseIngredientString`, `inferRegion`, transacción pg)
