# 🛒 Lista del Mandado

Planifica tu semana, cocina tranquilo y compra una sola vez.

Aplicación web de planeación de menú semanal con recetas mexicanas tradicionales. Eliges desayuno, comida y cena para cada día; la app consolida automáticamente los ingredientes en una **lista del mandado** única, ajustando cantidades, unificando repetidos y permitiéndote editarlos y marcarlos.

## ✨ Características

- **Menú semanal** (7 días × 3 tiempos) con control de porciones por platillo.
- **Catálogo de platillos** con 41 recetas mexicanas auténticas (Cochinita, Mole, Enchiladas, Tacos, Pozole, Birria, etc.).
- **Lista del mandado inteligente**: consolida ingredientes que se repiten entre días, escala cantidades por porciones y permite reemplazar/ajustar cada ingrediente.
- **Búsqueda** en tu colección + **búsqueda en internet** (recetario abierto) con prioridad a las recetas mexicanas.
- **Crea tu propio platillo** desde cero.
- **Imprimir / PDF** de la lista.
- **Imágenes reales** de cada receta (hosteadas en Supabase Storage para estabilidad).
- **Responsive** (móvil y escritorio) con menú visual tipo drawer + mega-menú.

## 🧱 Stack

| Capa | Tecnología |
|---|---|
| Frontend | HTML + CSS + JavaScript (estático, sin framework) |
| Base de datos / API | **Supabase** (Postgres + PostgREST REST) |
| Imágenes | **Supabase Storage** (bucket público `platillos`) |
| Despliegue | **Vercel** (estático) |

## 🚀 Despliegue (Vercel + GitHub)

1. Sube este repo a GitHub.
2. Importa el proyecto en [vercel.com/new](https://vercel.com/new).
3. **Framework Preset:** `Other` (proyecto estático, sin build).
4. Vercel lee `vercel.json` (rewrites a `index.html`) y sirve `app.js`, `style.css`, `public/`.
5. Deploy. Listo → `https://tu-proyecto.vercel.app`.

### Variables de entorno (para el frontend)

Las credenciales públicas de Supabase van en `index.html`:
```js
window.__SUPABASE_URL = "https://TU_REF.supabase.co";
window.__SUPABASE_ANON_KEY = "sb_publishable_..."; // anon pública (segura en frontend)
```

> No exponer la `service_role_key` en el frontend. Solo la anon es segura de publicar.

## 🛠️ Desarrollo local

```bash
npm install

# Opción A — frontend + Supabase directo (recomendado)
npx serve .          # abre http://localhost:3000
# o
npx serve -l 3000 .

# Opción B — con API Express (si quieres los endpoints /api)
npm run api          # sirve en http://localhost:3000
```

## 📁 Estructura

```
├── index.html        # Frontend principal
├── app.js            # Lógica de la app (menú, lista, búsqueda)
├── style.css         # Estilos
├── public/images/    # Imágenes propias de recetas (Subidas a Storage)
├── api/server.js     # API Express (opcional, para uso local)
├── supabase/         # Migraciones SQL + cliente
│   └── migrations/
└── scripts/          # Migración y seed de recetas desde la web
```

## 🔐 Nota de seguridad

- `.env` y `.env.*` están en `.gitignore`; nunca los subas.
- La `service_role_key` solo se usa para tareas administrativas (subir imágenes a Storage, migraciones), nunca se publica.
- Las lecturas de la app usan la **anon key** con políticas RLS `SELECT` públicas (ver `supabase/migrations/002_api_extensions.sql`).

---
Hecho con ❤ para tu hogar. **Menos es más.**