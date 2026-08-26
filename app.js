const DISHES = [];
const DEFAULT_IMG = "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&q=80";
// Platillo genérico de respaldo si el estado guardado referencia un dish inexistente (antes eran IDs 1-12 demo)
function fallbackUnknownDish(id){
  return {
    id: id,
    nombre: "Platillo no disponible",
    categoria: "comida",
    tiempo: "30 min",
    porciones: 2,
    veg: false,
    img: DEFAULT_IMG,
    ingredientes: [{ nombre: "Ingrediente", cantidad: 1, unidad: "pza", cat: "Abarrotes" }]
  };
}
const BASE_DISHES = DISHES;
const CUSTOM_KEY = "listaCustomDishes_v4";
let customDishes = loadCustom();
let netDishes = [];
let supabaseDishes = [];
function getAllDishes(){ return [...supabaseDishes, ...BASE_DISHES, ...customDishes, ...netDishes]; }
function findDish(id){ return getAllDishes().find(d=>d.id===id) || fallbackUnknownDish(id); }

// Normaliza categoría y unidad de ingredientes traídos de BD (corrige NULLs y unidades web sucias)
function normalizeIngCategoria(nombre, categoriaRaw, esAutoctono){
  if (categoriaRaw && ['Verduras','Proteína','Abarrotes','Lácteos'].includes(categoriaRaw)) return categoriaRaw;
  const low = (nombre||'').toLowerCase();
  if (/pollo|res|cerdo|carne|pavo|pescado|salmón|salmon|camarón|camaron|huevo|atún|atun|chorizo|tocino|jamón|bistec|arrachera/i.test(low)) return 'Proteína';
  if (/queso|leche|crema|yogur|mantequilla|mozzarella|parmesano|feta|oaxaca|panela/i.test(low)) return 'Lácteos';
  if (/harina|azúcar|azucar|arroz|frijol|aceite|miel|pasta|totopo|tortilla|tostada|pan|avena/i.test(low)) return 'Abarrotes';
  return esAutoctono ? 'Abarrotes' : 'Verduras';
}
function normalizeUnidad(raw){
  const u = (raw||'').toLowerCase().trim();
  if (!u) return 'pza';
  if (/kilos?|kg/.test(u)) return 'kg';
  if (/gramos?|\bg\b/.test(u)) return 'g';
  if (/litros?|\bl\b/.test(u) && !/mililitro/.test(u)) return 'l';
  if (/mililitros?|ml/.test(u)) return 'ml';
  if (/cucharadita|cdta/.test(u)) return 'cdta';
  if (/cucharada|cda/.test(u)) return 'cda';
  if (/taza/.test(u)) return 'taza';
  if (/pizca/.test(u)) return 'pizca';
  if (/dientes?/.test(u)) return 'dientes';
  if (/pzas?|piezas?|piezas/.test(u)) return u.includes('pza') && !u.includes('pzas') ? 'pza' : 'pzas';
  if (/onzas?/.test(u)) return 'oz';
  if (/libras?|lb/.test(u)) return 'lb';
  return raw.trim().slice(0,12) || 'pza';
}
function isRowPasoFalso(nombre){
  const n = (nombre||'').trim();
  if (n.length > 55) return true;
  if (/^(asar|cuece|por último|en una olla|por ultimo|cuando esté|deja que|adorn(a|e)|moler|reservar)/i.test(n)) return true;
  if (n.length > 40 && /[.]{2,}|\\r\\n/.test(n)) return true;
  return false;
}

// --- Integración Supabase/API ---
// Vercel estático: REST directo a Supabase (siempre encendido, sin servidor local).
// Local dev: si REST falla, cae a /api/recetas (api/server.js)
async function loadSupabaseDishes(){
  // Intento 1: Supabase REST directo (prioridad Vercel)
  try {
    const SUPA_URL = window.__SUPABASE_URL;
    const SUPA_KEY = window.__SUPABASE_ANON_KEY;
    if (SUPA_URL && SUPA_KEY) {
      const res = await fetch(`${SUPA_URL}/rest/v1/recetas?select=*,regiones(nombre),categorias(nombre)&order=id`, {
        headers: { apikey: SUPA_KEY, Authorization: `Bearer ${SUPA_KEY}` }
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length) {
          // Batched: trae ingredientes de todas las recetas en 1 query (Vercel-friendly)
          const recetaIds = data.map(r=> r.id);
          let ingByReceta = new Map();
          try {
            const inList = recetaIds.join(',');
            const r2 = await fetch(`${SUPA_URL}/rest/v1/receta_ingredientes?select=receta_id,cantidad,unidad_medida,ingredientes(nombre,categoria,es_autoctono)&receta_id=in.(${inList})`, {
              headers: { apikey: SUPA_KEY, Authorization: `Bearer ${SUPA_KEY}` }
            });
            if (r2.ok) {
              const ingRows = await r2.json();
              for (const row of ingRows) {
                const ingName = row.ingredientes?.nombre?.trim();
                if (!ingName || isRowPasoFalso(ingName)) continue;
                if (!ingByReceta.has(row.receta_id)) ingByReceta.set(row.receta_id, []);
                ingByReceta.get(row.receta_id).push({
                  nombre: ingName,
                  cantidad: Number(row.cantidad) || 1,
                  unidad: normalizeUnidad(row.unidad_medida),
                  cat: normalizeIngCategoria(ingName, row.ingredientes?.categoria, row.ingredientes?.es_autoctono)
                });
              }
            }
          } catch (e) { console.warn('[supabase] ingredientes batched falló', e.message); }
          supabaseDishes = data.map(r => {
            const realCatRaw = r.categorias?.nombre || r.categoria_nombre || 'comida';
            const rawCat = String(realCatRaw).toLowerCase();
            const mappedCat = rawCat.includes('antojito') ? 'cena' : rawCat.includes('desayuno') ? 'desayuno' : rawCat.includes('mole') ? 'comida' : 'comida';
            let ingredientes = ingByReceta.get(r.id) || [];
            if (!ingredientes.length) ingredientes = [{ nombre: 'Ver detalle en Supabase', cantidad: 1, unidad: 'pza', cat: 'Abarrotes' }];
            return {
              id: 10000 + r.id,
              _supabaseId: r.id,
              nombre: r.titulo,
              categoria: mappedCat,
              tiempo: `${r.tiempo_preparacion_min || 30} min`,
              porciones: r.porciones || 2,
              veg: !!r.es_veg,
              img: r.imagen_url || DEFAULT_IMG,
              ingredientes,  // ← AGREGAR ESTA LÍNEA
              categoria_nombre: r.categorias?.nombre || r.categoria_nombre || null,
              _fromSupabase: true
            };
          });
          console.log(`[supabase] ${supabaseDishes.length} recetas vía REST directo (batched)`);
          renderAll();
          return;
        }
      }
    }
  } catch (e) { console.warn('[supabase] REST directo falló', e.message); }
  // Intento 2: API local (api/server.js) — solo para dev con npm run api
  try {
    const res = await fetch('/api/recetas');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length) {
        supabaseDishes = await Promise.all(data.map(async r => {
          let ingredientes = [];
          try {
            const dres = await fetch(`/api/recetas/${r.id}`);
            if (dres.ok) {
              const detail = await dres.json();
              if (Array.isArray(detail.ingredientes) && detail.ingredientes.length) {
                ingredientes = detail.ingredientes.filter(i=> !isRowPasoFalso(i.nombre)).map(i => ({
                  nombre: i.nombre,
                  cantidad: Number(i.cantidad) || 1,
                  unidad: normalizeUnidad(i.unidad_medida),
                  cat: normalizeIngCategoria(i.nombre, i.categoria, i.es_autoctono)
                }));
              }
            }
          } catch {}
          if (!ingredientes.length) ingredientes = [{ nombre: 'Ver receta en Supabase', cantidad: 1, unidad: 'pza', cat: 'Abarrotes' }];
            const rawCat = (r.categoria_nombre || 'comida').toLowerCase();
            const mappedCat = rawCat.includes('antojito') ? 'cena' : rawCat.includes('desayuno') ? 'desayuno' : 'comida';
return {
              id: 10000 + r.id,
              _supabaseId: r.id,
              nombre: r.titulo,
              categoria: mappedCat,
              tiempo: `${r.tiempo_preparacion_min || 30} min`,
              porciones: r.porciones || 2,
              veg: !!r.es_veg,
              img: r.imagen_url || DEFAULT_IMG,
              ingredientes,  // ← AGREGAR ESTA LÍNEA
              _fromSupabase: true
            };
        }));
        console.log(`[supabase] ${supabaseDishes.length} recetas cargadas vía /api/recetas`);
        renderAll();
        return;
      }
    }
  } catch (e) { console.warn('[supabase] /api/recetas no disponible', e.message); }
}
window.addEventListener('DOMContentLoaded', () => { setTimeout(loadSupabaseDishes, 300); });

// Utilidades para priorizar mexicanas en búsqueda internet
function normalizeForCompare(s){
  return (s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
}
function searchSupabaseMexican(query, limit=6){
  if (!query || !supabaseDishes.length) return [];
  const q = normalizeForCompare(query);
  const terms = q.split(/\s+/).filter(w=>w.length>=2);
  const scored = supabaseDishes.map(d=>{
    const nameNorm = normalizeForCompare(d.nombre);
    const ingNorm = d.ingredientes.map(i=> normalizeForCompare(i.nombre)).join(' ');
    let score = 0;
    if (nameNorm.includes(q)) score += 10;
    terms.forEach(t=> { if (nameNorm.includes(t)) score += 3; if (ingNorm.includes(t)) score += 1; });
    return { d, score };
  }).filter(x=> x.score>0).sort((a,b)=> b.score - a.score).slice(0, limit).map(x=> x.d);
  // Si no hubo match textual, devuelve igualmente variedad mexicana (primeras supabase) para prioridad siempre
  if (!scored.length && q.length>=2) return supabaseDishes.slice(0, Math.min(limit, 4));
  return scored;
}
function loadCustom(){ try{ const r=localStorage.getItem(CUSTOM_KEY); if(r) return JSON.parse(r);}catch{} return []; }
function saveCustom(){ localStorage.setItem(CUSTOM_KEY, JSON.stringify(customDishes)); }

const DAYS = ["Lunes","Martes","Miércoles","Jueves","Viernes","Sábado","Domingo"];
const MEALS = ["desayuno","comida","cena"];
const MEAL_LABEL = {desayuno:"DESAYUNO", comida:"COMIDA", cena:"CENA"};
const STORAGE_KEY = "listaMandado_v4";
const CHECKED_KEY = "listaChecked_v4";
const OVERRIDES_KEY = "listaOverrides_v4";
const EXTRAS_KEY = "listaExtras_v4";

// sugerencias de reemplazo similar
const SUSTITUTOS = {
  "tortillas de maíz":["Tortillas de harina","Totopos","Tostadas"],
  "queso fresco":["Queso Oaxaca","Queso panela","Queso feta"],
  "queso oaxaca":["Queso fresco","Queso panela","Mozzarella fresca"],
  "pollo deshebrado":["Pavo deshebrado","Setas","Pollo en cubos"],
  "arrachera":["Bistec de res","Pechuga de pollo","Setas"],
  "crema":["Yogur natural","Crema vegana"],
  "cebolla blanca":["Cebolla morada","Cebollín"],
  "aceite de oliva":["Aceite vegetal","Aceite de aguacate"],
  "huevo":["Claras de huevo"],
  "leche":["Leche vegetal","Leche deslactosada"],
};

let state = loadState();
let checked = loadChecked();
let overrides = loadOverrides(); // Map key -> { cantidad, nombreOverride?, unidadOverride?, catOverride? }
let extras = loadExtras(); // array Ing
let filter = "all";
let search = "";
let pendingDish = null;
let pendingSlot = null; // "Lunes|comida" — recuerda desde dónde vino al ir a Platillos
let editingContext = null; // {day, meal}
let editorDraft = null;

function updatePendingBanner(){
  const banner = document.getElementById("pendingBanner");
  const txt = document.getElementById("pendingBannerText");
  if(!banner || !txt) return;
  if(pendingSlot){
    const [day,meal]=pendingSlot.split("|");
    txt.textContent = `📍 Eligiendo para ${day.toUpperCase()} — ${MEAL_LABEL[meal]}`;
    banner.style.display = "flex";
  } else {
    banner.style.display = "none";
  }
}
function clearPendingSlot(){
  pendingSlot = null;
  updatePendingBanner();
}
function assignDishToPendingSlot(dishId){
  if(!pendingSlot) return false;
  const [day,meal]=pendingSlot.split("|");
  const dish = findDish(dishId);
  if(!dish) return false;
  state[day][meal] = { dishId: dish.id, ingredientes: cloneIng(dish.ingredientes), porciones: dish.porciones };
  save();
  const assignedDay = day, assignedMeal = meal;
  clearPendingSlot();
  switchView("planner");
  // feedback sutil
  setTimeout(()=> alert(`✓ "${dish.nombre}" asignado a ${assignedDay} ${MEAL_LABEL[assignedMeal]}`), 150);
  return true;
}

function loadState(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    if(raw){
      const parsed = JSON.parse(raw);
      // ensure porciones exists
      DAYS.forEach(d=> MEALS.forEach(m=>{
        const s=parsed[d]?.[m];
        if(s && s.porciones==null){
          const dish=findDish(s.dishId);
          s.porciones = dish ? dish.porciones : 2;
        }
      }));
      return parsed;
    }
    // migrate v3
    const v3 = localStorage.getItem("listaMandado_v3");
    if(v3){
      const old = JSON.parse(v3);
      const migrated={};
      DAYS.forEach(d=>{
        migrated[d]={};
        MEALS.forEach(m=>{
          const s=old[d]?.[m];
          if(s){
            const dish=findDish(s.dishId);
            migrated[d][m]={ dishId:s.dishId, ingredientes: s.ingredientes || cloneIng(dish.ingredientes), porciones: s.porciones || dish.porciones };
          } else migrated[d][m]=null;
        });
      });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    }
    // migrate v2
    const v2 = localStorage.getItem("listaMandado_v2");
    if(v2){
      const old = JSON.parse(v2);
      const migrated = {};
      DAYS.forEach(d=>{
        const arr = old[d] || [];
        const map = (id)=>{
          if(!id) return null;
          const dish=findDish(id);
          return { dishId: id, ingredientes: cloneIng(dish.ingredientes), porciones: dish.porciones };
        };
        migrated[d] = { desayuno: map(arr[0]), comida: map(arr[1]), cena: map(arr[2]) };
      });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    }
  }catch{}
  return Object.fromEntries(DAYS.map(d=>[d, {desayuno:null, comida:null, cena:null}]));
}
function loadChecked(){ try{ const r=localStorage.getItem(CHECKED_KEY); if(r) return new Set(JSON.parse(r)); }catch{} return new Set();}
function loadOverrides(){ try{ const r=localStorage.getItem(OVERRIDES_KEY); if(r) return new Map(JSON.parse(r)); }catch{} return new Map();}
function loadExtras(){ try{ const r=localStorage.getItem(EXTRAS_KEY); if(r) return JSON.parse(r); }catch{} return []; }
function cloneIng(arr){ return arr.map(i=>({...i})); }
function save(){
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  localStorage.setItem(CHECKED_KEY, JSON.stringify([...checked]));
  localStorage.setItem(OVERRIDES_KEY, JSON.stringify([...overrides]));
  localStorage.setItem(EXTRAS_KEY, JSON.stringify(extras));
  renderAll();
}
function getAllSlots(){
  const out=[];
  DAYS.forEach(day=>{
    MEALS.forEach(meal=>{
      const slot = state[day][meal];
      if(slot){
        const dish = findDish(slot.dishId);
        if(dish) out.push({day, meal, slot, dish, ingredientes: slot.ingredientes});
      }
    });
  });
  return out;
}

// RENDER PLANNER 7x3 con porciones
function renderPlanner(){
  const grid = document.getElementById("planner");
  grid.innerHTML = "";
  const todayIdx = new Date().getDay()===0?6:new Date().getDay()-1;
  DAYS.forEach((day,idx)=>{
    const col = document.createElement("div");
    col.className = "day-col" + (idx===todayIdx ? " today":"");
    const filled = MEALS.filter(m=> state[day][m]).length;
    col.innerHTML = `<div class="day-head"><span class="day-name">${day}</span><span class="day-date">${filled}/3</span></div><div class="day-meals" id="meals-${day}"></div>`;
    const mealsDiv = col.querySelector(".day-meals");
    MEALS.forEach(meal=>{
      const slot = state[day][meal];
      const wrap = document.createElement("div");
      wrap.className = "meal-slot " + (slot ? "filled":"empty");
      if(slot){
        const dish = findDish(slot.dishId);
        const porciones = slot.porciones || dish.porciones;
        const factor = porciones / dish.porciones;
        wrap.innerHTML = `
          <div class="meal-label">${MEAL_LABEL[meal]} <span class="personas-badge">👥 ${porciones} pers.</span></div>
          <div class="meal-card">
            <img src="${dish.img}" alt="" onerror="this.onerror=null;this.src=DEFAULT_IMG">
            <div class="meal-info">
              <strong>${dish.nombre}</strong>
              <span>${dish.tiempo} • base ${dish.porciones} pers.</span>
            </div>
          </div>
          <div class="porciones-ctrl">
            <button data-por-dec="${day}|${meal}">−</button>
            <span>${porciones} personas</span>
            <button data-por-inc="${day}|${meal}">+</button>
          </div>
          <div class="meal-actions">
            <button class="btn-mini" data-edit="${day}|${meal}">EDITAR ING.</button>
            <button class="btn-mini ghost" data-change="${day}|${meal}">CAMBIAR</button>
            <button class="btn-mini remove" data-clear="${day}|${meal}">✕</button>
          </div>`;
      } else {
        wrap.innerHTML = `
          <div class="meal-label">${MEAL_LABEL[meal]}</div>
          <button class="slot-add" data-add-slot="${day}|${meal}">+ ${MEAL_LABEL[meal]}</button>`;
      }
      mealsDiv.appendChild(wrap);
    });
    grid.appendChild(col);
  });
  grid.querySelectorAll("[data-add-slot]").forEach(b=> b.addEventListener("click",()=> openPickerForSlot(b.dataset.addSlot)));
  grid.querySelectorAll("[data-change]").forEach(b=> b.addEventListener("click",()=> openPickerForSlot(b.dataset.change)));
  grid.querySelectorAll("[data-clear]").forEach(b=> b.addEventListener("click",()=>{
    const [day,meal]=b.dataset.clear.split("|"); state[day][meal]=null; save();
  }));
  grid.querySelectorAll("[data-edit]").forEach(b=> b.addEventListener("click",()=>{
    const [day,meal]=b.dataset.edit.split("|"); openIngredientEditor(day,meal);
  }));
  grid.querySelectorAll("[data-por-inc]").forEach(b=> b.addEventListener("click",()=>{
    const [day,meal]=b.dataset.porInc.split("|");
    const s=state[day][meal]; if(!s) return;
    s.porciones = Math.min(12, (s.porciones||1)+1); save();
  }));
  grid.querySelectorAll("[data-por-dec]").forEach(b=> b.addEventListener("click",()=>{
    const [day,meal]=b.dataset.porDec.split("|");
    const s=state[day][meal]; if(!s) return;
    s.porciones = Math.max(1, (s.porciones||1)-1); save();
  }));
}

function openPickerForSlot(slotKey){
  const [day,meal]=slotKey.split("|");
  pendingDish = null;
  const picker=document.getElementById("dayPicker");
  picker.classList.remove("picker-mode-catalog");
  document.getElementById("pickerTitle").textContent = `Selecciona el platillo para ${MEAL_LABEL[meal]} de ${day}`;
  const dishNameEl=document.getElementById("pickerDishName");
  dishNameEl.innerHTML = `<strong>${MEAL_LABEL[meal]}</strong> — Filtra por nombre o ingrediente. Resultados de internet aparecen al buscar ↗. <span style="font-size:12px;color:#757575">Tip: escribe al menos 2 letras para buscar.</span>`;
  const cont=document.getElementById("pickerDays");
  cont.innerHTML="";
  cont.style.gridTemplateColumns="1fr";

  // --- datos base: todos los platillos (colección + internet previo) ---
  let all = getAllDishes();
  let candidates = all.filter(d=> d.categoria===meal);
  let list = candidates.length ? candidates : all;

  // --- contador ---
  const countEl = document.getElementById("pickerCount");
  countEl.textContent = all.length + " de tus platillos";

  // --- builder de botones (reutilizable) ---
  function makeDishButton(d){
    const b=document.createElement("button");
    b.type="button";
    const isCustom = customDishes.some(c=>c.id===d.id);
    const isNet = netDishes.some(n=>n.id===d.id);
    const badge = isNet ? "INTERNET" : isCustom ? "MI COLECCIÓN" : "";
    const badgeHtml = badge ? `<span style="background:${isNet?'var(--accent)':'var(--sage)'};color:#fff;font-size:9px;padding:2px 5px;border-radius:999px;margin-left:6px;vertical-align:middle">${badge}</span>` : "";
    b.innerHTML = `<span style="display:flex;align-items:center;gap:8px;text-align:left;width:100%"><img src="${d.img}" style="width:36px;height:36px;object-fit:cover;border-radius:6px;flex-shrink:0" onerror="this.onerror=null;this.src=DEFAULT_IMG"><span style="flex:1"><strong style="display:block;font-size:13px">${d.nombre} ${badgeHtml}</strong><span style="font-size:11px;color:#757575">${d.tiempo} • ${d.porciones} pers. • ${d.categoria}</span></span></span>`;
    b.addEventListener("click",()=>{
      state[day][meal] = { dishId: d.id, ingredientes: cloneIng(d.ingredientes), porciones: d.porciones };
      save(); picker.close();
    });
    return b;
  }

  // --- render de la lista principal ---
  function renderList(data){
    cont.innerHTML = "";
    if(!data.length){
      cont.innerHTML = `<div class="empty" style="grid-column:1/-1;padding:16px">No hay platillos que coincidan</div>`;
      return;
    }
    data.forEach(d=> cont.appendChild(makeDishButton(d)));
  }

  // --- render inicial ---
  renderList(list);

  // --- buscador local en vivo ---
  const searcher = document.getElementById("pickerSearch");
  const netWrap = document.getElementById("pickerNetResults");
  if(searcher){
    let debounce=null;
    searcher.addEventListener("input",()=>{
      const q = searcher.value.trim().toLowerCase();
      if(!q){ renderList(list); netWrap.innerHTML=""; countEl.textContent = all.length + " de tus platillos"; return; }
      const filtered = all.filter(d=> d.nombre.toLowerCase().includes(q) || d.ingredientes.some(i=>i.nombre.toLowerCase().includes(q)));
      renderList(filtered);
      countEl.textContent = filtered.length + " resultado(s)";
    });

    // buscar en internet desde el picker (botón ↗)
    const netBtn = document.getElementById("pickerSearchNet");
    const doPickerNet = ()=>{ netBtn.click(); };
    netBtn.addEventListener("click", async ()=>{
      const q = searcher.value.trim();
      if(q.length < 2){
        netWrap.innerHTML = `<span style="font-size:11px;color:#757575">Escribe al menos 2 caracteres</span>`;
        return;
      }
      netWrap.innerHTML = `<span style="font-size:11px;color:#757575">🔎 Buscando "${q}" en internet…</span>`;
      await runPickerSearchNet(q);
    });

    // Enter en el buscador del picker = buscar en internet (como en el buscador principal),
    // sin dejar que el form[method=dialog] cierre el picker por submit implícito.
    searcher.addEventListener("keydown", e=>{
      if(e.key === "Enter"){
        e.preventDefault();
        e.stopPropagation();
        doPickerNet();
      }
    });
  }

  // --- botón crear ---
  document.getElementById("pickerCreate").addEventListener("click", ()=>{
    // abrir "Crear mi platillo" sin cerrar el picker: tras crear, se reasigna al slot
    pendingSlot = slotKey;           // recordar contexto
    updatePendingBanner();
    document.getElementById("createDishDialog").showModal();
  });

  // --- render de resultados internet dentro del picker ---
  async function runPickerSearchNet(q){
    try{
      netWrap.innerHTML = `<span style="font-size:11px;color:#757575">🔎 Buscando "${q}" en recetario…</span>`;
      const queryEn = translateQuery(q);
      const queriesToTry = [q, queryEn];
      const words = q.trim().split(/\s+/);
      if(q.trim().split(/\s+/).length > 1){
        words.forEach(w=> queriesToTry.push(translateQuery(w)));
      }
      let meals=null;
      for(const qq of [...new Set(queriesToTry)]){
        meals = await fetchMealDB(qq);
        if(meals) break;
      }
      if(!meals){
        // fallback por ingrediente
        for(const w of words){
          try{
            const r2=await fetch("https://www.themealdb.com/api/json/v1/1/filter.php?i="+encodeURIComponent(w));
            const d2=await r2.json();
            if(d2.meals && d2.meals.length){
              meals=[];
              for(const mm of d2.meals.slice(0,4)){
                const r3=await fetch("https://www.themealdb.com/api/json/v1/1/lookup.php?i="+mm.idMeal);
                const d3=await r3.json();
                if(d3.meals) meals.push(d3.meals[0]);
              }
              break;
            }
          }catch{}
        }
      }
      const mexicanMeals = await fetchMexicanFiltered(q, queryEn);
      let combined=[]; const seen=new Set();
      const pushU=(arr)=>{ if(!arr) return; arr.forEach(m=>{ const key=m.idMeal||m.strMeal; if(!seen.has(key)){ seen.add(key); combined.push(m); } }); };
      pushU(meals); pushU(mexicanMeals);
      if(!combined.length){ netWrap.innerHTML=`<span style="font-size:11px;color:#757575">Sin resultados de internet. Prueba otro término o crea tu platillo.</span>`; return; }

      // parsear ingredientes igual que searchInternet
      const parsed = combined.slice(0,8).map(m=>{
        const ingredientes=[];
        for(let i=1;i<=20;i++){
          const ing=m["strIngredient"+i]; const meas=m["strMeasure"+i];
          if(ing && ing.trim()){
            const qty=parseFloat(meas)||1;
            const unidadRaw = meas && meas.includes("g") ? "g" : meas && meas.toLowerCase().includes("ml") ? "ml" : (meas||"pzas").trim()||"pzas";
            const unidad = shouldTranslate() ? translateUnitEs(unidadRaw) : unidadRaw;
            const nombreEn = ing.trim();
            const nombre = translateIngredientEs(nombreEn);
            const catEn=nombreEn.toLowerCase();
            const cat = /chicken|beef|pork|salmon|fish|egg|shrimp|pollo|res|cerdo|salmón|pescado|huevo|camarón/i.test(catEn) ? "Proteína" : /cheese|milk|cream|parmesan|queso|leche|crema/i.test(catEn) ? "Lácteos" : /flour|sugar|rice|pasta|oil|harina|azúcar|arroz/i.test(catEn) ? "Abarrotes" : "Verduras";
            ingredientes.push({nombre, cantidad:isNaN(qty)?1:qty, unidad, cat});
          }
        }
        const cat = m.strCategory && /breakfast/i.test(m.strCategory) ? "desayuno" : /dessert|starter/i.test(m.strCategory) ? "cena" : "comida";
        const nombreEs = translateDishEs(m.strMeal);
        return {
          id: 10000 + Math.floor(Math.random()*90000),
          nombre: nombreEs, categoria: cat, tiempo:"30 min", porciones:2,
          veg: !/chicken|beef|pork|fish|salmon|shrimp|pollo|res|cerdo|salmón|pescado|camarón/i.test(m.strMeal + ingredientes.map(x=>x.nombre).join(" ")),
          img: m.strMealThumb || "https://images.unsplash.com/photo-1543353071-873f17a7a088?w=600",
          ingredientes: ingredientes.length ? ingredientes : [{nombre:"Ingrediente principal",cantidad:200,unidad:"g",cat:"Abarrotes"}],
          origen:"internet", _pickerTemp:true
        };
      });

      // agregar a netDishes (persistencia parcial) y re-render
      parsed.forEach(p=>{ netDishes.push(p); all.push(p); });
      // limpiar resultados previos y renderizar botones reales (con listeners vivos)
      netWrap.innerHTML="";
      const netGrid=document.createElement("div");
      netGrid.style.cssText="display:grid;gap:8px;margin-top:6px";
      parsed.forEach(p=>{
        const el=document.createElement("button");
        el.type="button";
        el.style.cssText="text-align:left;display:flex;align-items:center;gap:8px;background:var(--white);border:1px solid var(--accent);padding:10px;border-radius:10px;font-size:13px";
        el.innerHTML=`<img src="${p.img}" onerror="this.onerror=null;this.src=DEFAULT_IMG" style="width:36px;height:36px;object-fit:cover;border-radius:6px">
          <span><strong style="display:block;color:var(--accent)">${p.nombre}</strong>
          <span style="font-size:11px;color:#757575">internet · ${p.tiempo} · ${p.porciones} pers.</span></span>`;
        el.addEventListener("click",()=>{
          if(!customDishes.find(x=>x.id===p.id)){
            customDishes.push({...p});
            saveCustom();
          }
          state[day][meal]={ dishId:p.id, ingredientes:cloneIng(p.ingredientes), porciones:p.porciones };
          save();
          // re-render picker (cierra y vuelve a abrir rápido para refrescar)
          cont.innerHTML="";
          picker.close();
          renderPlanner();
          switchView("planner");
          setTimeout(()=>alert(`✓ "${p.nombre}" asignado a ${day} ${MEAL_LABEL[meal]}`),150);
        });
        netGrid.appendChild(el);
      });
      netWrap.appendChild(netGrid);
      countEl.textContent = all.length + " de tus platillos";
      // si el buscador está activo, re-render con el query
      if(searcher.value.trim()){
        const qS=searcher.value.trim().toLowerCase();
        renderList(all.filter(d=> d.nombre.toLowerCase().includes(qS) || d.ingredientes.some(i=>i.nombre.toLowerCase().includes(qS))));
      }
    }catch(e){
       netWrap.innerHTML=`<span style="font-size:11px;color:#757575">📡 Sin conexión o sin resultados. Intenta de nuevo o elige "Crear mi platillo".</span>`;
    }
  }

  // --- Acciones al pie del picker ---
  const actions = document.createElement("div");
  actions.style.cssText = "display:flex;flex-direction:column;gap:8px;margin-top:8px";
  if(candidates.length && candidates.length !== all.length){
    const more=document.createElement("button");
    more.type="button";
    more.textContent="Ver todos los platillos ("+all.length+")";
    more.style.cssText="background:#f5f5f5;border:1px dashed var(--border);padding:10px;border-radius:10px;font-weight:700;font-size:12px";
    more.addEventListener("click",()=>{
      const missing = all.filter(x=> !candidates.some(c=> c.id===x.id));
      cont.innerHTML="";
      [...candidates, ...missing].forEach(d=> cont.appendChild(makeDishButton(d)));
      countEl.textContent = all.length + " de tus platillos";
    });
    actions.appendChild(more);
  }
  const goCatalog=document.createElement("button");
  goCatalog.type="button";
  goCatalog.textContent="Ir al panel de Platillos para elegir →";
  goCatalog.style.cssText="background:var(--accent);color:var(--white);border:none;padding:11px;border-radius:999px;font-weight:800;font-size:13px;box-shadow:0 2px 8px rgba(0,0,0,0.15)";
  goCatalog.addEventListener("click",()=>{
    pendingSlot = slotKey;
    updatePendingBanner();
    picker.close();
    switchView("catalogo");
    document.getElementById("search")?.focus();
  });
  actions.appendChild(goCatalog);
  const cancelHint=document.createElement("div");
  cancelHint.style.cssText="text-align:center;font-size:11px;color:#9C8B7A";
  cancelHint.textContent="Se recordará que es para "+day+" "+MEAL_LABEL[meal]+" — solo pulsa CANCELAR para salir.";
  actions.appendChild(cancelHint);
  cont.appendChild(actions);
  picker.showModal();
}

// CATALOG
function renderCatalog(){
  const grid=document.getElementById("catalogGrid");
  let list = getAllDishes().filter(d=>{
    if(filter!=="all"){
      if(filter==="veg") return d.veg;
      if(d.categoria!==filter) return false;
    }
    if(search){
      const q=search.toLowerCase();
      return d.nombre.toLowerCase().includes(q) || d.ingredientes.some(i=>i.nombre.toLowerCase().includes(q));
    }
    return true;
  });
    document.getElementById("catalogCount").textContent = list.length+" recetas disponibles";
  grid.innerHTML="";
  if(!list.length){
    grid.innerHTML=`<div class="empty" style="grid-column:1/-1">Sin resultados para "${search}"</div>`;
    return;
  }
  list.forEach(d=>{
    const isCustom = customDishes.some(c=>c.id===d.id);
    const isNet = netDishes.some(n=>n.id===d.id);
    const badge = isNet ? "INTERNET" : isCustom ? "MI COLECCIÓN" : "";
    const badgeColor = isNet ? "var(--accent)" : "var(--sage)";
    const badgeHtml = badge ? ` <span style="background:${badgeColor};color:#fff;font-size:9px;padding:2px 6px;border-radius:999px;vertical-align:middle">${badge}</span>` : "";
    const borderStyle = badge ? `border:1px solid ${badgeColor}` : "";
    const el=document.createElement("div");
    el.className="card-dish";
    if(borderStyle) el.style.cssText = borderStyle;
    let addLabel = "+ AGREGAR";
    let addTitle = "Agregar a mi semana";
    if(pendingSlot){
      const [pd,pm]=pendingSlot.split("|");
      addLabel = `✓ ASIGNAR A ${pd.toUpperCase()} ${MEAL_LABEL[pm]}`;
      addTitle = `Asignar directo a ${pd} ${pm}`;
    }
    el.innerHTML=`
      <img src="${d.img}" alt="${d.nombre}" loading="lazy" onerror="this.onerror=null;this.src=DEFAULT_IMG">
      <div class="card-body">
        <h3>${d.nombre.toUpperCase()}${badgeHtml}</h3>
        <div class="meta"><span>${d.tiempo}</span>•<span>${d.categoria.toUpperCase()}</span>•<span>👥 ${d.porciones} pers.</span>${d.veg?`•<span>VEG</span>`:""}</div>
        <div class="ingredients-preview">${d.ingredientes.slice(0,3).map(i=>i.nombre).join(" • ")} +${d.ingredientes.length-3} más</div>
      </div>
      <div class="card-actions">
        <button class="btn-outline small" data-detail="${d.id}">VER RECETA</button>
        <button class="btn-black small" data-add-dish="${d.id}" title="${addTitle}">${addLabel}</button>
      </div>`;
    grid.appendChild(el);
  });
  grid.querySelectorAll("[data-detail]").forEach(b=> b.addEventListener("click",()=> openDetail(Number(b.dataset.detail))));
  grid.querySelectorAll("[data-add-dish]").forEach(b=> b.addEventListener("click",()=>{
    const id = Number(b.dataset.addDish);
    if(pendingSlot){ assignDishToPendingSlot(id); return; }
    openPickerForCatalog(id);
  }));
}

function openPickerForCatalog(dishId){
  // Si venimos desde Mi Semana, asignar directo sin preguntar
  if(pendingSlot){
    assignDishToPendingSlot(dishId);
    return;
  }
  pendingDish = dishId;
  const dish = findDish(dishId);
  if(!dish) return;
  const picker=document.getElementById("dayPicker");
  picker.classList.add("picker-mode-catalog");
  document.getElementById("pickerTitle").textContent="📅 ¿Dónde lo agregamos?";
  document.getElementById("pickerDishName").textContent=dish.nombre + " — elige día y tiempo";
  const cont=document.getElementById("pickerDays");
  cont.innerHTML="";
  cont.style.gridTemplateColumns="1fr";

  // helper: render un slot de comida
  function makeMealSlot(day,meal){
    const filled = state[day][meal];
    const isMatch = dish.categoria===meal;
    const div=document.createElement("div");
    div.className="picker-slot " + (filled ? "filled" : "empty");
    if(filled){
      const existing = findDish(filled.dishId);
      div.innerHTML = `<span style="display:flex;align-items:center;gap:8px"><span class="ocupado">✕ OCUPADO</span><span style="font-size:11px">${existing ? existing.nombre : 'platillo'}</span></span>`;
      div.title="Ya tienes " + (existing ? existing.nombre : 'un platillo') + " en esta comida";
      div.disabled=true;
    } else {
      div.innerHTML = `<span style="display:flex;align-items:center;gap:8px">+ ASIGNAR<span style="font-size:11px;font-weight:400">${MEAL_LABEL[meal]}</span></span>`;
      div.title = isMatch ? "Recomendado para " + MEAL_LABEL[meal] : "Asignar a " + MEAL_LABEL[meal] + " de " + day;
      div.addEventListener("click",()=>{
        state[day][meal] = { dishId: dish.id, ingredientes: cloneIng(dish.ingredientes), porciones: dish.porciones };
        save();
        picker.close();
        // feedback
        setTimeout(()=> alert(`✓ "${dish.nombre}" asignado a ${day} ${MEAL_LABEL[meal]}`), 150);
      });
    }
    return div;
  }

  // helper: render un día con acordeón (single-open + scrollIntoView)
  function makeDayRow(day, open, idx){
    const openSlots = MEALS.filter(m=> !state[day][m]).length;
    const hasAvailable = openSlots > 0;
    const isToday = idx === todayIdx;
    const dayIcon = ["🥊","🥇","🥈","🥉","🌪️","🌪️","🌪️"][idx] || "📅"; // visual día distintivo
    const summary=document.createElement("div");
    summary.className="day-toggle" + (open ? " open" : "");
    summary.innerHTML = `<span style="display:flex;align-items:center;gap:8px"><span class="day-icon">${dayIcon}</span><span class="day-name">${day}</span></span><span class="toggle-mark">${open ? '▾' : '▸'} <span class="toggle-count">${hasAvailable ? openSlots + ' libre' + (openSlots>1?'s':'') : '✓ completo'}</span></span>`;
    const body=document.createElement("div");
    body.className="day-body" + (open ? " expanded" : "");
    const meals=document.createElement("div");
    meals.className="day-meals";
    MEALS.forEach(m=> meals.appendChild(makeMealSlot(day, m)));
    body.appendChild(meals);

    summary.addEventListener("click",()=>{
      const wasOpen = summary.classList.contains("open");
      // single-open: cerrar todos los demás
      DAYS.forEach((d,i)=>{
        const row=document.querySelector(`.day-row[data-day="${d}"]`);
        const bd=document.querySelector(`.day-body[data-day="${d}"]`);
        if(!row){ return; }
        const isOpen = row.classList.contains("open");
        if(d===day){
          row.classList.toggle("open",!wasOpen);
          bd.classList.toggle("expanded",!wasOpen);
        } else {
          row.classList.remove("open");
          bd.classList.remove("expanded");
        }
      });
      const isOpen = !wasOpen;
      summary.classList.toggle("open",isOpen);
      body.classList.toggle("expanded",isOpen);
      summary.querySelector(".toggle-mark").textContent = isOpen ? "▾ " : "▸ ";
      summary.querySelector(".toggle-count").textContent = hasAvailable ? (isOpen ? '' : openSlots + ' libre' + (openSlots>1?'s':'')) + (isOpen ? '' : '') : "completo";
      // scrollIntoView para que las 3 comidas entren visibles
      if(isOpen){ row.scrollIntoView({block:"nearest",behavior:"smooth"}); }
    });
    const row=document.createElement("div");
    row.className="day-row";
    row.dataset.day=day;
    body.dataset.day=day;
    row.appendChild(summary);
    row.appendChild(body);
    if(isToday){ summary.style.borderLeft="3px solid var(--accent)"; }
    return row;
  }

  // Render días: primer día con slot libre abierto, hoy resaltado
  const todayIdx = new Date().getDay()===0 ? 6 : new Date().getDay()-1;
  const firstFreeIdx = DAYS.findIndex(day => MEALS.some(m=> !state[day][m]));
  const openIdx = firstFreeIdx === -1 ? todayIdx : firstFreeIdx;
  DAYS.forEach((day,idx)=>{
    cont.appendChild(makeDayRow(day, idx === openIdx, idx));
  });

   // Apertura inicial: el día libre se abre ya visible con las 3 comidas
   // (scrollIntoView garantiza Cena no quede cortada debajo del viewport)
  requestAnimationFrame(()=>{
    const firstDayRow=document.querySelector(`.day-row[data-day="${DAYS[openIdx]}"]`);
    if(firstDayRow) firstDayRow.scrollIntoView({block:"nearest",behavior:"smooth"});
  });

   // Acciones al pie
  const foot=document.createElement("div");
  foot.className="picker-footer";
  const gotoPlanner=document.createElement("button");
  gotoPlanner.type="button";
  gotoPlanner.className="btn-outline full";
  gotoPlanner.textContent="Ir a Mi Semana →";
  gotoPlanner.style.cssText="margin-top:12px;border:1px dashed var(--border)";
  gotoPlanner.addEventListener("click",()=>{
    picker.close();
    pendingSlot = null;
    switchView("planner");
  });
  cont.appendChild(foot);
  picker.showModal();
}

// AGGREGATION con escalado por porciones + overrides + extras
function aggregate(){
  const map = new Map();
  getAllSlots().forEach(({day,meal, dish, ingredientes, slot})=>{
    const factor = (slot.porciones || dish.porciones) / dish.porciones;
    ingredientes.forEach(ing=>{
      const qtyScaled = ing.cantidad * factor;
      const key = ing.nombre.toLowerCase()+"|"+ing.unidad+"|"+ing.cat;
      if(map.has(key)){
        const e=map.get(key);
        e.cantidad += qtyScaled;
        e.origenes.push({day, meal, dish: dish.nombre, qty: qtyScaled, baseQty: ing.cantidad, unidad: ing.unidad, porciones: slot.porciones, factor});
      } else {
        map.set(key,{nombre:ing.nombre, cantidad: qtyScaled, unidad:ing.unidad, cat:ing.cat, origenes:[{day, meal, dish:dish.nombre, qty:qtyScaled, baseQty: ing.cantidad, unidad:ing.unidad, porciones: slot.porciones, factor}]});
      }
    });
  });
  // apply overrides (qty delta or rename)
  // overrides stores key -> {cantidad, nombre, unidad, cat}
  // For qty, we override cantidad directly. For rename, we need to move entry? Simpler: qty override only. Rename via extra handling: if nombre override, we treat as new key (old removed, new added) - handled by re-keying after.
  // Implement rename: if override has nombre, we create new key entry and delete old.
  const finalMap = new Map(map);
  overrides.forEach((ov, key)=>{
    if(finalMap.has(key)){
      const entry = finalMap.get(key);
      if(ov.cantidad != null) entry.cantidad = ov.cantidad;
      if(ov.nombre){
        // rename: change nombre and rekey
        const newKey = ov.nombre.toLowerCase()+"|"+(ov.unidad||entry.unidad)+"|"+(ov.cat||entry.cat);
        entry.nombre = ov.nombre;
        if(ov.unidad) entry.unidad = ov.unidad;
        if(ov.cat) entry.cat = ov.cat;
        if(newKey !== key){
          finalMap.delete(key);
          if(finalMap.has(newKey)){
            finalMap.get(newKey).cantidad += entry.cantidad;
            finalMap.get(newKey).origenes.push(...entry.origenes);
          } else {
            finalMap.set(newKey, entry);
          }
        }
      }
    }
  });
  // add extras
  extras.forEach(ing=>{
    const key = ing.nombre.toLowerCase()+"|"+ing.unidad+"|"+ing.cat;
    if(finalMap.has(key)){
      finalMap.get(key).cantidad += ing.cantidad;
      finalMap.get(key).origenes.push({day:"Extra", meal:"", dish:"Manual", qty: ing.cantidad, unidad: ing.unidad});
    } else {
      finalMap.set(key,{nombre:ing.nombre, cantidad:ing.cantidad, unidad:ing.unidad, cat:ing.cat, origenes:[{day:"Extra",meal:"",dish:"Manual", qty:ing.cantidad, unidad:ing.unidad}]});
    }
  });

  const groups={};
  for(let v of finalMap.values()){
    if(!groups[v.cat]) groups[v.cat]=[];
    groups[v.cat].push(v);
  }
  Object.values(groups).forEach(arr=> arr.sort((a,b)=> a.nombre.localeCompare(b.nombre)));
  return {map: finalMap, groups, totalUnique: finalMap.size, rawCount: map.size};
}

function renderLista(){
  const {groups, totalUnique} = aggregate();
  const planned = getAllSlots();
  const main=document.getElementById("listaMain");
  main.innerHTML="";
  if(!planned.length && !extras.length){
    main.innerHTML=`<div class="empty"><h3 style="font-family:'Bebas Neue';font-size:28px">TU LISTA ESTÁ VACÍA</h3><p>Asigna desayuno, comida y cena a cada día. Aquí verás los ingredientes sumados —si se repiten, se consolidan— y podrás ajustar cantidades o reemplazarlos.</p><button class="btn-black" style="margin-top:12px" data-view="catalogo">EXPLORAR PLATILLOS</button></div>`;
    main.querySelector("[data-view=catalogo]")?.addEventListener("click",()=> switchView("catalogo"));
  } else {
    const order=["Verduras","Proteína","Abarrotes","Lácteos"];
    const cats = Object.keys(groups).sort((a,b)=> order.indexOf(a)-order.indexOf(b));
    cats.forEach(cat=>{
      const sec=document.createElement("div");
      sec.className="group";
      const items=groups[cat];
      sec.innerHTML=`<div class="group-head"><h3>${cat.toUpperCase()}</h3><span>${items.length} items</span></div>`;
      items.forEach(ing=>{
        const key = ing.nombre.toLowerCase()+"|"+ing.unidad+"|"+ing.cat;
        const isChecked = checked.has(key);
        const origenText = ing.origenes.map(o=> `${o.day.slice(0,3)} ${o.meal? MEAL_LABEL[o.meal].slice(0,3):""}: ${o.dish} (${formatQty(o.qty)} ${o.unidad})`).join(" + ");
        const row=document.createElement("div");
        row.className="ingredient-row"+(isChecked?" checked":"");
        row.innerHTML=`
          <input type="checkbox" ${isChecked?"checked":""} data-key="${key}">
          <div class="ing-main"><div class="ing-name">${ing.nombre}</div><div class="ing-meta" title="${origenText}">${origenText}</div></div>
          <div class="qty-stepper">
            <button data-dec="${key}">−</button>
            <span class="ing-qty">${formatQty(ing.cantidad)} ${ing.unidad}</span>
            <button data-inc="${key}">+</button>
          </div>
          <button class="btn-replace" data-replace="${key}" title="Reemplazar">⇄</button>
          <button class="btn-del" data-del="${key}" title="Quitar">✕</button>`;
        sec.appendChild(row);
      });
      main.appendChild(sec);
    });
    // bind checkboxes
    main.querySelectorAll('input[type="checkbox"]').forEach(cb=> cb.addEventListener("change",()=>{
      if(cb.checked) checked.add(cb.dataset.key); else checked.delete(cb.dataset.key);
      save();
    }));
    // stepper
    main.querySelectorAll("[data-inc]").forEach(b=> b.addEventListener("click",()=>{
      const key=b.dataset.inc;
      const {map}=aggregate();
      const entry=map.get(key);
      if(!entry) return;
      const newQty = entry.cantidad + stepForUnit(entry.unidad);
      overrides.set(key, {...(overrides.get(key)||{}), cantidad: newQty});
      save();
    }));
    main.querySelectorAll("[data-dec]").forEach(b=> b.addEventListener("click",()=>{
      const key=b.dataset.dec;
      const {map}=aggregate();
      const entry=map.get(key);
      if(!entry) return;
      const step=stepForUnit(entry.unidad);
      const newQty = Math.max(0, entry.cantidad - step);
      if(newQty===0){
        // remove? keep 0
      }
      overrides.set(key, {...(overrides.get(key)||{}), cantidad: newQty});
      save();
    }));
    main.querySelectorAll("[data-del]").forEach(b=> b.addEventListener("click",()=>{
      const key=b.dataset.del;
      // delete by setting qty 0 and removing from map via override? simpler: remove overrides and filter out? We'll add to checked and hide? Better remove: set cantidad 0
      overrides.set(key,{...(overrides.get(key)||{}), cantidad:0});
      // also remove from extras if matches
      const [nombre] = key.split("|");
      extras = extras.filter(e=> e.nombre.toLowerCase()!==nombre);
      save();
      // if cantidad 0, we will filter in render? Need to filter out zero entries
      // quick hack: delete zero entries from display by removing override and extras and also need to remove from map? We'll just delete key from overrides and rely on next aggregate to show 0 -> we filter
      // Instead, we truly delete: remove from map by deleting override and not showing zero
      // So after save, if cantidad 0, we need to actually remove ingredient from view: we keep override 0 but render will skip 0
    }));
    main.querySelectorAll("[data-replace]").forEach(b=> b.addEventListener("click",()=>{
      const key=b.dataset.replace;
      const {map}=aggregate();
      const entry=map.get(key);
      if(!entry) return;
      const nuevo = prompt(`Reemplazar "${entry.nombre}" por:`, entry.nombre);
      if(nuevo && nuevo.trim() && nuevo.trim().toLowerCase()!==entry.nombre.toLowerCase()){
        const sugeridos = SUSTITUTOS[entry.nombre.toLowerCase()] || [];
        overrides.set(key,{...(overrides.get(key)||{}), nombre: nuevo.trim()});
        save();
      }
    }));
    // filter zero cantidades in final display
    // remove rows with 0 cantidad by hiding (aggregate already has 0, we hide)
    main.querySelectorAll(".ingredient-row").forEach(row=>{
      const qtyText=row.querySelector(".ing-qty").textContent;
      if(qtyText.startsWith("0 ")) row.style.display="none";
    });
  }
  const sPlat=document.getElementById("sPlatillos");
  const sIng=document.getElementById("sIngredientes");
  const sPen=document.getElementById("sPendientes");
  if(sPlat) sPlat.textContent = planned.length+" / 21";  if(sIng) sIng.textContent = [...aggregate().map.values()].filter(v=>v.cantidad>0).length;
  const pending = [...aggregate().map.values()].filter(v=>v.cantidad>0).length - [...checked].filter(k=>{
    const e=aggregate().map.get(k);
    return e && e.cantidad>0;
  }).length;
  if(sPen) sPen.textContent = pending<0?0:pending;
  const bar=document.getElementById("progressBar");
  const total = [...aggregate().map.values()].filter(v=>v.cantidad>0).length;
  const done = [...checked].filter(k=> aggregate().map.get(k) && aggregate().map.get(k).cantidad>0).length;
  if(bar) bar.style.width = total? (done/total*100)+"%":"0%";
  document.getElementById("listaPlatillosCount").textContent = planned.length+" platillos";
}

function stepForUnit(unidad){
  if(unidad==="pza" || unidad==="pzas" || unidad==="dientes") return 1;
  if(unidad==="g" || unidad==="ml") return 50;
  return 1;
}
function formatQty(n){
  if(Number.isInteger(n)) return n;
  return Number(n.toFixed(2)).toString().replace(".", ",");
}

function renderAll(){
  renderPlanner();
  renderCatalog();
  renderLista();
  const agg=aggregate();
  const visible = [...agg.map.values()].filter(v=>v.cantidad>0).length;
  document.getElementById("badgeCount").textContent = visible;
  document.getElementById("heroCount").textContent = visible;
  const planned=getAllSlots().length;
  document.getElementById("subCount").textContent = planned+" planeados • "+visible+" ingredientes";
}

// DETAIL
function openDetail(id){
  const dish=findDish(id);
  if(!dish) return;
  const inner=document.getElementById("detailInner");
  inner.innerHTML=`
    <img class="detail-img" src="${dish.img}" onerror="this.onerror=null;this.src=DEFAULT_IMG">
    <div class="detail-body">
      <h3>${dish.nombre.toUpperCase()}</h3>
      <div class="detail-meta">${dish.tiempo} • ${dish.porciones} porciones • ${dish.categoria.toUpperCase()}</div>
      <h4 style="font-size:12px;letter-spacing:0.6px;margin:14px 0 8px">INGREDIENTES BASE</h4>
      <ul class="ing-list">${dish.ingredientes.map(i=> `<li><span>${i.nombre}</span><strong>${formatQty(i.cantidad)} ${i.unidad}</strong></li>`).join("")}</ul>
      <p style="font-size:12px;color:#757575;margin-top:8px">Podrás editarlos a tu gusto después de agregarlo a un día.</p>
      <button class="btn-black full" id="detailAdd" style="margin-top:16px">+ AGREGAR A MI SEMANA</button>
      <button class="btn-outline full" onclick="document.getElementById('detailDialog').close()">CERRAR</button>
    </div>`;
  document.getElementById("detailDialog").showModal();
  document.getElementById("detailAdd").addEventListener("click",()=>{
    document.getElementById("detailDialog").close();
    openPickerForCatalog(id);
  });
}

// INGREDIENT EDITOR con porciones
function openIngredientEditor(day, meal){
  editingContext={day,meal};
  const slot=state[day][meal];
  if(!slot) return;
  const dish=findDish(slot.dishId);
  editorDraft = cloneIng(slot.ingredientes);
  document.getElementById("editorTitle").textContent = `${dish.nombre} — ${MEAL_LABEL[meal]} ${day}`;
  const factor = (slot.porciones||dish.porciones)/dish.porciones;
  document.getElementById("editorSubtitle").innerHTML = `Ajusta para <strong>${slot.porciones} personas</strong> (base ${dish.porciones}). Cambia personas aquí: <button class="btn-mini" id="editPorDec">−</button> <strong id="editPorVal">${slot.porciones}</strong> <button class="btn-mini" id="editPorInc">+</button><br><span style="font-size:11px;color:#9C8B7A">Las cantidades se calculan automáticamente. Si editas un ingrediente, queda fijo para este día.</span>`;
  renderEditorList();
  document.getElementById("ingredientEditor").showModal();
  setTimeout(()=>{
    const dec=document.getElementById("editPorDec"), inc=document.getElementById("editPorInc"), val=document.getElementById("editPorVal");
    if(dec) dec.addEventListener("click",()=>{ slot.porciones=Math.max(1, (slot.porciones||1)-1); val.textContent=slot.porciones; document.getElementById("editorSubtitle").innerHTML=document.getElementById("editorSubtitle").innerHTML; save(); openIngredientEditor(day,meal); });
    if(inc) inc.addEventListener("click",()=>{ slot.porciones=Math.min(12, (slot.porciones||1)+1); val.textContent=slot.porciones; save(); openIngredientEditor(day,meal); });
  },0);
}
function renderEditorList(){
  const list=document.getElementById("editorList");
  list.innerHTML="";
  const slotForFactor = editingContext ? state[editingContext.day][editingContext.meal] : null;
  const dishForFactor = slotForFactor ? findDish(slotForFactor.dishId) : null;
  const factorEdit = (slotForFactor && dishForFactor) ? (slotForFactor.porciones/dishForFactor.porciones) : 1;
  editorDraft.forEach((ing, idx)=>{
    const row=document.createElement("div");
    row.className="editor-row";
    const sug = SUSTITUTOS[ing.nombre.toLowerCase()] || [];
    const scaledHint = factorEdit!==1 ? `→ ${formatQty(ing.cantidad*factorEdit)} ${ing.unidad}` : "";
    row.innerHTML=`
      <div>
        <input class="editor-name" data-idx="${idx}" value="${ing.nombre}" placeholder="Ingrediente" style="width:100%">
        ${scaledHint ? `<small style="color:var(--accent);font-weight:700">${scaledHint}</small>` : ""}
      </div>
      <input class="editor-qty" data-idx="${idx}" type="number" min="0" step="0.5" value="${ing.cantidad}">
      <select class="editor-unit" data-idx="${idx}"><option ${ing.unidad==="pzas"?"selected":""}>pzas</option><option ${ing.unidad==="pza"?"selected":""}>pza</option><option ${ing.unidad==="g"?"selected":""}>g</option><option ${ing.unidad==="ml"?"selected":""}>ml</option><option ${ing.unidad==="dientes"?"selected":""}>dientes</option></select>
      <select class="editor-cat" data-idx="${idx}"><option ${ing.cat==="Verduras"?"selected":""}>Verduras</option><option ${ing.cat==="Proteína"?"selected":""}>Proteína</option><option ${ing.cat==="Abarrotes"?"selected":""}>Abarrotes</option><option ${ing.cat==="Lácteos"?"selected":""}>Lácteos</option></select>
      <select class="editor-sust" data-idx="${idx}" title="Reemplazar por similar"><option value="">⇄ similar</option>${sug.map(s=>`<option>${s}</option>`).join("")}</select>
      <button class="btn-del" data-del-idx="${idx}">✕</button>
    `;
    list.appendChild(row);
  });
  list.querySelectorAll(".editor-name").forEach(inp=> inp.addEventListener("input",e=>{ editorDraft[Number(e.target.dataset.idx)].nombre=e.target.value; }));
  list.querySelectorAll(".editor-qty").forEach(inp=> inp.addEventListener("input",e=>{ editorDraft[Number(e.target.dataset.idx)].cantidad=parseFloat(e.target.value)||0; }));
  list.querySelectorAll(".editor-unit").forEach(sel=> sel.addEventListener("change",e=>{ editorDraft[Number(e.target.dataset.idx)].unidad=e.target.value; }));
  list.querySelectorAll(".editor-cat").forEach(sel=> sel.addEventListener("change",e=>{ editorDraft[Number(e.target.dataset.idx)].cat=e.target.value; }));
  list.querySelectorAll(".editor-sust").forEach(sel=> sel.addEventListener("change",e=>{
    const idx=Number(e.target.dataset.idx);
    if(e.target.value) editorDraft[idx].nombre=e.target.value;
    renderEditorList();
  }));
  list.querySelectorAll("[data-del-idx]").forEach(b=> b.addEventListener("click",()=>{
    editorDraft.splice(Number(b.dataset.delIdx),1); renderEditorList();
  }));
}

function switchView(view){
  // si salimos de catalogo sin asignar, mantener pendingSlot hasta cancelar explícito — pero si vamos a planner vacio, no molestar
  document.querySelectorAll(".view").forEach(v=> v.classList.remove("active"));
  document.getElementById("view-"+view).classList.add("active");
  document.querySelectorAll(".nav-link").forEach(n=> n.classList.toggle("active", n.dataset.view===view));
  window.scrollTo({top: document.querySelector("main").offsetTop - 80, behavior:"smooth"});
  if(view==="lista") renderLista();
  if(view==="catalogo") { updatePendingBanner(); renderCatalog(); }
  // si va a planner y quedó pending, lo mantenemos pero actualiza banner oculto
}

// EVENTS
document.querySelectorAll("[data-view]").forEach(b=> b.addEventListener("click",()=> switchView(b.dataset.view)));
document.querySelectorAll(".chip").forEach(c=> c.addEventListener("click",()=>{
  document.querySelectorAll(".chip").forEach(x=>x.classList.remove("active"));
  c.classList.add("active"); filter=c.dataset.filter; renderCatalog();
}));
document.getElementById("search").addEventListener("input",e=>{ search=e.target.value; renderCatalog();});
document.getElementById("btnClear").addEventListener("click",()=>{
  if(confirm("¿Limpiar toda la semana? Se borrarán desayuno, comida y cena de los 7 días.")){ DAYS.forEach(d=> MEALS.forEach(m=> state[d][m]=null)); checked.clear(); overrides.clear(); extras=[]; save();}
});
document.getElementById("btnPrint").addEventListener("click",()=>{ switchView("lista"); setTimeout(()=> window.print(),300);});
document.getElementById("btnPrint2").addEventListener("click",()=> window.print());
document.getElementById("btnCopy").addEventListener("click",()=>{
  const {groups}=aggregate();
  let txt="LISTA DEL MANDADO\n\n";
  Object.entries(groups).forEach(([cat,arr])=>{
    const visible=arr.filter(a=>a.cantidad>0);
    if(!visible.length) return;
    txt+=cat.toUpperCase()+":\n";
    visible.forEach(i=> txt+=`• ${i.nombre} — ${formatQty(i.cantidad)} ${i.unidad}  (${i.origenes.map(o=>o.dish).join(", ")})\n`);
    txt+="\n";
  });
  navigator.clipboard.writeText(txt).then(()=> alert("📋 Lista copiada al portapapeles"));
});
document.getElementById("btnShare").addEventListener("click",async()=>{
  const {groups}=aggregate();
  let txt="Mi lista del mandado:\n";
  Object.values(groups).flat().filter(i=>i.cantidad>0).forEach(i=> txt+=`• ${i.nombre} ${formatQty(i.cantidad)} ${i.unidad}\n`);
  if(navigator.share) try{ await navigator.share({title:"Lista del Mandado", text:txt});}catch{}
  else alert(txt);
});
document.getElementById("btnClearChecked").addEventListener("click",()=>{ checked.clear(); save();});
document.getElementById("btnResetOverrides").addEventListener("click",()=>{ overrides.clear(); save();});
document.getElementById("btnAddExtra").addEventListener("click",()=>{
  const nombre=prompt("Ingrediente extra (ej. Papel aluminio):");
  if(!nombre) return;
  const cantidad=parseFloat(prompt("Cantidad:", "1"))||1;
  const unidad=prompt("Unidad (pzas, g, ml, pza):","pzas")||"pzas";
  const cat=prompt("Categoría (Verduras, Proteína, Abarrotes, Lácteos):","Abarrotes")||"Abarrotes";
  extras.push({nombre: nombre.trim(), cantidad, unidad, cat});
  save(); switchView("lista");
});
document.getElementById("btnAutoWeek").addEventListener("click",()=>{
  DAYS.forEach(d=>{
    MEALS.forEach(m=>{
      if(!state[d][m]){
        const pool = getAllDishes().filter(x=>x.categoria===m);
        const pick = pool[Math.floor(Math.random()*pool.length)];
        state[d][m]={ dishId: pick.id, ingredientes: cloneIng(pick.ingredientes), porciones: pick.porciones};
      }
    });
  });
  save();
});
document.getElementById("hamburger").addEventListener("click",()=> document.getElementById("mainNav").classList.toggle("open"));
document.getElementById("btnAddIng").addEventListener("click",()=>{
  const nombre=document.getElementById("newIngName").value.trim();
  const cantidad=parseFloat(document.getElementById("newIngQty").value)||0;
  const unidad=document.getElementById("newIngUnit").value;
  const cat=document.getElementById("newIngCat").value;
  if(!nombre) return alert("📝 Ingresa el nombre del ingrediente");
  editorDraft.push({nombre, cantidad, unidad, cat});
  document.getElementById("newIngName").value=""; document.getElementById("newIngQty").value="";
  renderEditorList();
});
document.getElementById("btnCancelEdit").addEventListener("click",()=> document.getElementById("ingredientEditor").close());
document.getElementById("btnSaveEdit").addEventListener("click",()=>{
  if(editingContext){
    state[editingContext.day][editingContext.meal].ingredientes = editorDraft;
    save();
  }
  document.getElementById("ingredientEditor").close();
});

// --- BUSCAR EN INTERNET (TheMealDB + traducción + fallback) ---
const ES_TO_EN = { "ensalada":"salad", "cesar":"caesar", "césar":"caesar", "pollo":"chicken", "carne":"beef", "res":"beef", "cerdo":"pork", "puerco":"pork", "pescado":"fish", "camaron":"shrimp", "camarón":"shrimp", "arroz":"rice", "pasta":"pasta", "sopa":"soup", "pozole":"soup", "taco":"taco", "enchilada":"enchilada", "queso":"cheese", "huevo":"egg", "papa":"potato", "papas":"potato", "frijol":"beans", "frijoles":"beans", "jitomate":"tomato", "tomate":"tomato", "cebolla":"onion", "ajo":"garlic", "lechuga":"lettuce", "aguacate":"avocado", "atun":"tuna", "atún":"tuna", "salmon":"salmon", "salmón":"salmon" };
function translateQuery(q){
  return q.toLowerCase().split(/\s+/).map(w=> ES_TO_EN[w] || w).join(" ");
}
// Detección automática de idioma — navigator.language
function getUserLang(){
  try{ const l=(navigator.language||navigator.userLanguage||"es-MX").toLowerCase(); return l.startsWith("es") ? "es" : "en"; }catch{ return "es"; }
}
function shouldTranslate(){ return getUserLang()==="es"; }
// Diccionario solo offline EN→ES (sin APIs externas)
const EN_TO_ES_WORD = {
  chicken:"pollo", beef:"res", pork:"cerdo", fish:"pescado", shrimp:"camarón", salmon:"salmón", tuna:"atún",
  onion:"cebolla", onions:"cebollas", garlic:"ajo", tomato:"jitomate", tomatoes:"jitomates", potato:"papa", potatoes:"papas",
  cheese:"queso", tortilla:"tortilla", tortillas:"tortillas", avocado:"aguacate", lime:"limón", lemon:"limón",
  cilantro:"cilantro", chili:"chile", chilli:"chile", pepper:"pimiento", peppers:"pimientos", beans:"frijoles", bean:"frijol",
  rice:"arroz", corn:"maíz", "sour cream":"crema ácida", cream:"crema", salsa:"salsa", salt:"sal", sugar:"azúcar",
  flour:"harina", oil:"aceite", olive:"oliva", egg:"huevo", eggs:"huevos", milk:"leche", butter:"mantequilla",
  lettuce:"lechuga", cabbage:"col", carrot:"zanahoria", cucumber:"pepino", spinach:"espinaca", mushroom:"champiñón", mushrooms:"champiñones",
  pork:"cerdo", ham:"jamón", chorizo:"chorizo", cumin:"comino", oregano:"orégano", cinnamon:"canela", clove:"clavo",
  broth:"caldo", stock:"caldo", water:"agua", vinegar:"vinagre", honey:"miel", chocolate:"chocolate", vanilla:"vainilla",
  chicken:"pollo", turkey:"pavo", duck:"pato", bacon:"tocino", sausage:"salchicha", sauce:"salsa", paste:"pasta",
  powder:"polvo", ground:"molida", fresh:"fresco", dried:"seco", green:"verde", red:"rojo", yellow:"amarillo", white:"blanco", black:"negro",
  sweet:"dulce", sour:"ácido", hot:"picante", mild:"suave", large:"grande", small:"pequeño", chopped:"picado", sliced:"rebanado", diced:"en cubos",
  bread:"pan", bun:"bollo", dough:"masa", yeast:"levadura", honey:"miel", nut:"nuez", nuts:"nueces", peanut:"cacahuate",
  almond:"almendra", pecan:"nuez", walnut:"nuez", sesame:"ajonjolí", "sesame seeds":"ajonjolí", cilantro:"cilantro", parsley:"perejil",
  thyme:"tomillo", basil:"albahaca", bay:"laurel", paprika:"paprika", curry:"curry", "chicken breast":"pechuga de pollo", "chicken breasts":"pechuga de pollo",
  "ground beef":"carne molida", "pork loin":"lomo de cerdo", "black beans":"frijoles negros", "kidney beans":"frijoles rojos",
  "corn tortillas":"tortillas de maíz", "flour tortillas":"tortillas de harina", "olive oil":"aceite de oliva", "vegetable oil":"aceite vegetal",
  "tomato sauce":"salsa de jitomate", "chicken broth":"caldo de pollo", "beef broth":"caldo de res", "sour cream":"crema ácida",
  "cheddar cheese":"queso cheddar", "mozzarella cheese":"queso mozzarella", "parmesan cheese":"queso parmesano", "feta cheese":"queso feta",
  "green chili":"chile verde", "red chili":"chile rojo", "jalapeño":"jalapeño", "chipotle":"chipotle", "ancho":"ancho", "pasilla":"pasilla",
  "poblano":"poblano", "habanero":"habanero", "avocado":"aguacate", "lime juice":"jugo de limón", "lemon juice":"jugo de limón",
  "cilantro leaves":"hojas de cilantro", "onion powder":"polvo de cebolla", "garlic powder":"polvo de ajo"
};
const EN_TO_ES_DISH_PHRASE = {
  "tacos":"Tacos", "burritos":"Burritos", "enchiladas":"Enchiladas", "quesadilla":"Quesadilla", "quesadillas":"Quesadillas",
  "tamales":"Tamales", "tamale":"Tamal", "pozole":"Pozole", "chilaquiles":"Chilaquiles", "sopes":"Sopes",
  "tostadas":"Tostadas", "gorditas":"Gorditas", "flautas":"Flautas", "enchilada":"Enchilada", "taco":"Taco",
  "chicken tacos":"Tacos de pollo", "beef tacos":"Tacos de res", "pork tacos":"Tacos de cerdo", "fish tacos":"Tacos de pescado",
  "chicken enchiladas":"Enchiladas de pollo", "beef enchiladas":"Enchiladas de res", "cheese enchiladas":"Enchiladas de queso",
  "chicken soup":"Sopa de pollo", "tortilla soup":"Sopa de tortilla", "black bean soup":"Sopa de frijol negro",
  "guacamole":"Guacamole", "salsa verde":"Salsa verde", "salsa roja":"Salsa roja", "mole":"Mole", "mole poblano":"Mole poblano",
  "cochinita pibil":"Cochinita pibil", "carnitas":"Carnitas", "barbacoa":"Barbacoa", "birria":"Birria", "fajitas":"Fajitas",
  "nachos":"Nachos", "burrito":"Burrito", "chimichanga":"Chimichanga"
};
function translateWord(word){
  const low=word.toLowerCase();
  return EN_TO_ES_WORD[low] || word;
}
function translateIngredientEs(ingEn){
  if(!shouldTranslate()) return ingEn;
  const low=ingEn.toLowerCase().trim();
  if(EN_TO_ES_WORD[low]) return EN_TO_ES_WORD[low].charAt(0).toUpperCase()+EN_TO_ES_WORD[low].slice(1);
  // intenta frase completa
  // probar split y traducir palabra por palabra
  const parts=low.split(/\s+/);
  // si es frase conocida con 2-3 palabras, busca en dict
  if(EN_TO_ES_WORD[low]) return EN_TO_ES_WORD[low];
  const translatedParts=parts.map(p=> EN_TO_ES_WORD[p]||p);
  // capitaliza primera
  const out=translatedParts.join(" ");
  return out.charAt(0).toUpperCase()+out.slice(1);
}
function translateDishEs(dishEn){
  if(!shouldTranslate()) return dishEn;
  const low=dishEn.toLowerCase().trim();
  if(EN_TO_ES_DISH_PHRASE[low]) return EN_TO_ES_DISH_PHRASE[low];
  if(EN_TO_ES_WORD[low]) return EN_TO_ES_WORD[low].charAt(0).toUpperCase()+EN_TO_ES_WORD[low].slice(1);
  // palabra por palabra
  return dishEn.split(/\s+/).map(w=> {
    const lw=w.toLowerCase().replace(/[^a-záéíóúñ]/g,"");
    const tr=EN_TO_ES_WORD[lw]||w;
    return tr.charAt(0).toUpperCase()+tr.slice(1);
  }).join(" ");
}
function translateUnitEs(unitEn){
  if(!shouldTranslate()) return unitEn;
  const low=(unitEn||"").toLowerCase();
  if(low.includes("cup")) return unitEn.replace(/cup/gi,"taza");
  if(low.includes("tbsp")||low.includes("tablespoon")) return unitEn.replace(/tbsp|tablespoon/gi,"cda");
  if(low.includes("tsp")||low.includes("teaspoon")) return unitEn.replace(/tsp|teaspoon/gi,"cdta");
  if(low.includes("ounce")||low.includes("oz")) return unitEn.replace(/ounce|oz/gi,"oz");
  if(low.includes("pound")||low.includes("lb")) return unitEn.replace(/pound|lb/gi,"lb");
  return unitEn;
}
function fallbackDishFor(query){
  const q = query.toLowerCase();
  // Recetas conocidas Mexicanas no en TheMealDB
  if(q.includes("cesar") || q.includes("césar")){
    return { nombre:"Ensalada César", categoria:"cena", tiempo:"15 min", porciones:2, veg:false, img:"https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600",
      ingredientes:[{nombre:"Lechuga romana", cantidad:1, unidad:"pza", cat:"Verduras"},{nombre:"Crutones", cantidad:60, unidad:"g", cat:"Abarrotes"},{nombre:"Queso parmesano", cantidad:40, unidad:"g", cat:"Lácteos"},{nombre:"Pechuga de pollo", cantidad:200, unidad:"g", cat:"Proteína"},{nombre:"Aderezo César", cantidad:60, unidad:"ml", cat:"Abarrotes"},{nombre:"Anchoas (opcional)", cantidad:20, unidad:"g", cat:"Proteína"},{nombre:"Limón", cantidad:1, unidad:"pza", cat:"Verduras"}]};
  }
  if(q.includes("pozole")) return { nombre:"Pozole rojo", categoria:"comida", tiempo:"90 min", porciones:4, veg:false, img:"https://images.unsplash.com/photo-1547592180-85f173990554?w=600",
    ingredientes:[{nombre:"Maíz pozolero", cantidad:500, unidad:"g", cat:"Abarrotes"},{nombre:"Carne de cerdo", cantidad:600, unidad:"g", cat:"Proteína"},{nombre:"Chile guajillo", cantidad:40, unidad:"g", cat:"Verduras"},{nombre:"Cebolla blanca", cantidad:1, unidad:"pza", cat:"Verduras"},{nombre:"Rábano", cantidad:100, unidad:"g", cat:"Verduras"},{nombre:"Lechuga", cantidad:80, unidad:"g", cat:"Verduras"},{nombre:"Limón", cantidad:3, unidad:"pzas", cat:"Verduras"}]};
  if(q.includes("enchilada")) return { nombre: query.split(" ").map(w=>w[0].toUpperCase()+w.slice(1)).join(" "), categoria:"comida", tiempo:"35 min", porciones:2, veg:false, img:"https://images.unsplash.com/photo-1534766555764-ce878a5e3a2b?w=600",
    ingredientes:[{nombre:"Tortillas de maíz", cantidad:8, unidad:"pzas", cat:"Abarrotes"},{nombre:"Salsa verde/roja", cantidad:250, unidad:"ml", cat:"Abarrotes"},{nombre:"Pollo deshebrado", cantidad:300, unidad:"g", cat:"Proteína"},{nombre:"Queso fresco", cantidad:80, unidad:"g", cat:"Lácteos"},{nombre:"Crema", cantidad:60, unidad:"ml", cat:"Lácteos"}]};
  // genérico
  const cap = query.split(" ").map(w=> w[0]? w[0].toUpperCase()+w.slice(1):"").join(" ");
  return { nombre: cap, categoria:"comida", tiempo:"25 min", porciones:2, veg:true, img:"https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=600",
    ingredientes:[{nombre:"Ingrediente principal: "+cap, cantidad:300, unidad:"g", cat:"Abarrotes"},{nombre:"Verdura fresca", cantidad:150, unidad:"g", cat:"Verduras"},{nombre:"Aceite de oliva", cantidad:15, unidad:"ml", cat:"Abarrotes"},{nombre:"Sal y pimienta", cantidad:5, unidad:"g", cat:"Abarrotes"}]};
}

async function fetchMealDB(q){
  try{
    const r=await fetch("https://www.themealdb.com/api/json/v1/1/search.php?s="+encodeURIComponent(q));
    const d=await r.json();
    if(d.meals && d.meals.length) return d.meals;
  }catch{}
  return null;
}
async function fetchMexicanFiltered(queryEs, queryEn){
  try{
    const r=await fetch("https://www.themealdb.com/api/json/v1/1/filter.php?a=Mexican");
    const d=await r.json();
    if(!d.meals || !d.meals.length) return [];
    const qEsLow=queryEs.toLowerCase();
    const qEnLow=queryEn.toLowerCase();
    const terms=[qEsLow,qEnLow,...qEsLow.split(/\s+/),...qEnLow.split(/\s+/)].filter(w=>w.length>=3);
    const matched=d.meals.filter(m=>{
      const name=m.strMeal.toLowerCase();
      return terms.some(t=> name.includes(t));
    });
    // si no hay match, trae 4 mexicanos populares como variedad SIEMPRE (antes solo con query <3 chars)
    const toFetch = matched.length ? matched.slice(0,4) : d.meals.slice(0,4);
    if(!toFetch.length) return [];
    const out=[];
    for(const mm of toFetch){
      try{
        const r3=await fetch("https://www.themealdb.com/api/json/v1/1/lookup.php?i="+mm.idMeal);
        const d3=await r3.json();
        if(d3.meals && d3.meals[0]) out.push(d3.meals[0]);
      }catch{}
    }
    return out;
  }catch{ return []; }
}

async function searchInternet(query){
  const hint=document.getElementById("searchHint");
  const wrap=document.getElementById("netResultsWrap");
  const grid=document.getElementById("netGrid");
  if(!query || query.trim().length<2){
    hint.style.display="none"; wrap.style.display="none"; netDishes=[]; renderCatalog(); return;
  }
  // aplica idioma detectado
  document.documentElement.lang = getUserLang();
  hint.style.display="block"; hint.classList.add("visible"); hint.textContent="🔎 Buscando '"+query+"' en internet...";
  grid.innerHTML="<div class='empty' style='grid-column:1/-1'>Buscando '"+query+"' en recetario...</div>";
  wrap.style.display="block";
  try{
    const queryEn = translateQuery(query);
    const queriesToTry = [query, queryEn];
    if(query.trim().split(/\s+/).length>1){
      queriesToTry.push(...query.trim().split(/\s+/).map(w=> translateQuery(w)));
    }
    let meals=null;
    for(const q of [...new Set(queriesToTry)]){
      meals = await fetchMealDB(q);
      if(meals) break;
    }
    if(!meals){
      const words = queryEn.split(/\s+/);
      for(const w of words){
        try{
          const r2=await fetch("https://www.themealdb.com/api/json/v1/1/filter.php?i="+encodeURIComponent(w));
          const d2=await r2.json();
          if(d2.meals && d2.meals.length){
            meals=[];
            for(const mm of d2.meals.slice(0,4)){
              const r3=await fetch("https://www.themealdb.com/api/json/v1/1/lookup.php?i="+mm.idMeal);
              const d3=await r3.json();
              if(d3.meals) meals.push(d3.meals[0]);
            }
            break;
          }
        }catch{}
      }
    }
    // B búsqueda extra mexicana para variedad (paralela)
    const mexicanMeals = await fetchMexicanFiltered(query, queryEn);
    // combina generales + mexicanos sin duplicar idMeal
    let combined = [];
    const seen=new Set();
    const pushUnique=(arr)=>{
      if(!arr) return;
      arr.forEach(m=>{
        const key=m.idMeal||m.strMeal;
        if(!seen.has(key)){ seen.add(key); combined.push(m); }
      });
    };
    pushUnique(meals);
    pushUnique(mexicanMeals);
    if(!combined.length) combined=null;
    else meals=combined;
    netDishes=[];
    const knownFb = fallbackDishFor(query);
    const qLow = query.toLowerCase();
    const isKnown = qLow.includes("cesar") || qLow.includes("césar") || qLow.includes("pozole") || qLow.includes("enchilada");
    if(meals && meals.length){
      meals.slice(0,8).forEach(m=>{
        const ingredientes=[];
        for(let i=1;i<=20;i++){
          const ing=m["strIngredient"+i];
          const meas=m["strMeasure"+i];
          if(ing && ing.trim()){
            const qty = parseFloat(meas) || 1;
            const unidadRaw = meas && meas.includes("g") ? "g" : meas && meas.toLowerCase().includes("ml") ? "ml" : (meas||"pzas").trim()||"pzas";
            const unidad = shouldTranslate() ? translateUnitEs(unidadRaw) : unidadRaw;
            const nombreEn = ing.trim();
            const nombre = translateIngredientEs(nombreEn);
            const catEn=nombreEn.toLowerCase();
            const cat = /chicken|beef|pork|salmon|fish|egg|shrimp|pollo|res|cerdo|salmón|pescado|huevo|camarón/i.test(catEn) ? "Proteína" : /cheese|milk|cream|parmesan|queso|leche|crema/i.test(catEn) ? "Lácteos" : /flour|sugar|rice|pasta|oil|harina|azúcar|arroz/i.test(catEn) ? "Abarrotes" : "Verduras";
            ingredientes.push({nombre, cantidad: isNaN(qty)?1:qty, unidad, cat});
          }
        }
        const cat = m.strCategory && /breakfast/i.test(m.strCategory) ? "desayuno" : /dessert|starter/i.test(m.strCategory) ? "cena" : "comida";
        const nombreEs = translateDishEs(m.strMeal);
        netDishes.push({
          id: 10000 + Math.floor(Math.random()*90000),
          nombre: nombreEs,
          categoria: cat,
          tiempo: "30 min",
          porciones: 2,
          veg: !/chicken|beef|pork|fish|salmon|shrimp|pollo|res|cerdo|salmón|pescado|camarón/i.test(m.strMeal + ingredientes.map(x=>x.nombre).join(" ")),
          img: m.strMealThumb || "https://images.unsplash.com/photo-1543353071-873f17a7a088?w=600",
          ingredientes: ingredientes.length? ingredientes : [{nombre:"Ingrediente principal", cantidad:200, unidad:"g", cat:"Abarrotes"}],
          origen: "internet"
        });
      });
      if(isKnown){
        const fb = {...knownFb, id: 90000 + Math.floor(Math.random()*9000), origen:"sugerido"};
        // fb ya viene en español, no traducir
        netDishes.unshift(fb);
        const langNote = shouldTranslate() ? " (incluye auténticas mexicanas, traducidas al español)" : " (incluye Mexican)";
        hint.textContent = "✓ "+(netDishes.length-1)+" recetas de internet"+langNote+" + 1 sugerencia para '"+query+"'"
      } else {
        const langNote = shouldTranslate() ? " (incluye auténticas mexicanas, traducidas al español)" : " (incluye Mexican)";
        hint.textContent = "✓ "+netDishes.length+" recetas traídas de internet para '"+query+"'"+langNote
      }
    } else {
      const fb = {...knownFb, id: 90000 + Math.floor(Math.random()*9000), origen:"sugerido"};
      netDishes=[fb];
      hint.textContent = "📡 Sin resultados de internet para '"+query+"'. Te sugerimos '"+fb.nombre+"' (editable). Puedes personalizarlo y agregarlo."
    }
    // --- Prioridad mexicana: siempre primero (BD Supabase) ---
    const priorityMexican = searchSupabaseMexican(query, 6);
    const priorityNorms = new Set(priorityMexican.map(d=> normalizeForCompare(d.nombre)));
    // dedupe internet que duplique nombre de una mexicana prioritaria
    netDishes = netDishes.filter(d=> !priorityNorms.has(normalizeForCompare(d.nombre)));
    if (priorityMexican.length) {
      const internetCount = netDishes.length;
      hint.textContent = `✓ ${priorityMexican.length} receta(s) auténticas de tu colección + ${internetCount} de internet para '${query}'`+" (listas para agregar)"
    }
    // render net grid: primero mexicanas (BD), luego internet
    const combinedForRender = [...priorityMexican.map(d=> ({...d, origen:'mexicana', _isPriorityMexican:true})), ...netDishes];
    grid.innerHTML="";
    combinedForRender.forEach(d=>{
      const isMexicana = d.origen==='mexicana';
      const badge = d.origen==="sugerido" ? "SUGERIDO" : isMexicana ? "MEXICANA" : "INTERNET";
      const badgeColor = d.origen==="sugerido" ? "var(--sage)" : isMexicana ? "#1a7a4c" : "var(--accent)";
      const el=document.createElement("div");
      el.className="card-dish";
      el.style.border="1px solid "+badgeColor;
      let netAddLabel = isMexicana ? "+ AGREGAR" : "+ TRAER";
      if(pendingSlot){
        const [pd,pm]=pendingSlot.split("|");
        netAddLabel = `✓ ASIGNAR A ${pd.toUpperCase()} ${MEAL_LABEL[pm]}`;
      }
      el.innerHTML=`
        <img src="${d.img}" alt="${d.nombre}" onerror="this.onerror=null;this.src=DEFAULT_IMG">
        <div class="card-body">
          <h3>${d.nombre.toUpperCase()} <span style="background:${badgeColor};color:#fff;font-size:10px;padding:2px 6px;border-radius:999px;vertical-align:middle">${badge}</span></h3>
          <div class="meta"><span>${d.tiempo}</span>•<span>${d.categoria.toUpperCase()}</span>•<span>👥 ${d.porciones}</span>${d.origen==="sugerido" ? "•<span>EDITABLE</span>": isMexicana ? "•<span>AUTÉNTICA</span>":""}</div>
          <div class="ingredients-preview">${d.ingredientes.slice(0,3).map(i=>i.nombre).join(" • ")} • editable al agregar</div>
        </div>
        <div class="card-actions">
          <button class="btn-outline small" data-net-detail="${d.id}">VER</button>
          <button class="btn-black small" data-net-add="${d.id}">${netAddLabel}</button>
        </div>`;
      grid.appendChild(el);
    });
    grid.querySelectorAll("[data-net-detail]").forEach(b=> b.addEventListener("click",()=> openDetail(Number(b.dataset.netDetail))));
    grid.querySelectorAll("[data-net-add]").forEach(b=> b.addEventListener("click",()=>{
      const id=Number(b.dataset.netAdd);
      // buscar primero en mexicanas prioritarias (supabase), luego en internet
      let dish = priorityMexican.find(x=>x.id===id) || netDishes.find(x=>x.id===id);
      if(!dish) dish = findDish(id);
      if(!dish) return;
      // Si viene desde Mi Semana, asignar directo (mexicanas ya están en supabaseDishes, no duplicar en custom)
      if(pendingSlot){
        if(dish._fromSupabase){
          // ya existe en supabaseDishes, no hace falta custom
          assignDishToPendingSlot(dish.id);
          return;
        }
        if(!customDishes.find(x=>x.id===id)){
          customDishes.push(dish);
          saveCustom();
        }
        netDishes = netDishes.filter(x=>x.id!==id);
        assignDishToPendingSlot(id);
        renderAll();
        return;
      }
      // flujo normal
      if(dish._fromSupabase){
        // mexicana de BD: solo asignar (ya está en catálogo), avisa
        alert("'"+dish.nombre+"' ya está en tu colección mexicana. Asígnalo desde Platillos o Mi Semana.");
        return;
      }
      if(!customDishes.find(x=>x.id===id)){
        customDishes.push(dish);
        saveCustom();
      }
      netDishes = netDishes.filter(x=>x.id!==id);
      renderAll();
      alert("'"+dish.nombre+"' agregado a tu colección. Ahora puedes asignarlo a tu semana.");
    }));
    renderCatalog();
  }catch(e){
     hint.textContent="📡 Sin conexión o sin resultados. Intenta de nuevo o elige 'Crear mi platillo'.";
  }
}

// --- CREAR PLATILLO DESDE CERO ---
let createDraftIngs=[];
let createPorciones=2;
function renderCreateList(){
  const list=document.getElementById("createIngList");
  list.innerHTML="";
  if(!createDraftIngs.length) list.innerHTML="<div class='empty' style='padding:12px'>Sin ingredientes aún — agrégalos abajo</div>";
  createDraftIngs.forEach((ing,idx)=>{
    const row=document.createElement("div");
    row.className="editor-row";
    row.innerHTML=`<span style="font-size:13px;font-weight:600">${ing.nombre}</span><span>${ing.cantidad} ${ing.unidad}</span><span>${ing.cat}</span><button class="btn-del" data-cdel="${idx}">✕</button>`;
    list.appendChild(row);
  });
  list.querySelectorAll("[data-cdel]").forEach(b=> b.addEventListener("click",()=>{ createDraftIngs.splice(Number(b.dataset.cdel),1); renderCreateList(); }));
}

// init + bindings nuevos
try{ document.documentElement.lang = getUserLang(); }catch{}
renderAll();
updatePendingBanner();
document.getElementById("detailDialog").addEventListener("click",e=>{ if(e.target===document.getElementById("detailDialog")) e.target.close(); });
document.getElementById("ingredientEditor").addEventListener("click",e=>{ if(e.target===document.getElementById("ingredientEditor")) e.target.close(); });
document.getElementById("createDishDialog").addEventListener("click",e=>{ if(e.target===document.getElementById("createDishDialog")) e.target.close(); });
// dayPicker: NO cerrar al hacer clic fuera ni con Esc — solo con botón CANCELAR/selección
const dayPickerEl = document.getElementById("dayPicker");
dayPickerEl.addEventListener("cancel", e=> e.preventDefault());
dayPickerEl.addEventListener("click", e=>{ if(e.target===dayPickerEl) e.preventDefault(); });
// pendingSlot banner cancel
document.getElementById("pendingBannerCancel")?.addEventListener("click", ()=>{
  clearPendingSlot();
  renderCatalog();
});
// si el usuario navega directo a Platillos sin contexto, no hay pending; el banner se gestiona en switchView
document.querySelectorAll('[data-view="planner"]').forEach(b=> b.addEventListener("click", ()=>{
  // no limpiar pendingSlot automáticamente — el usuario decide con Cancelar
  // pero si quiere, puede limpiar al volver a semana sin asignar: descomenta siguiente línea
  // clearPendingSlot();
}));

// Buscar en internet bindings
document.getElementById("btnSearchNet").addEventListener("click",()=> searchInternet(document.getElementById("search").value.trim()));
document.getElementById("search").addEventListener("keydown",e=>{ if(e.key==="Enter"){ e.preventDefault(); searchInternet(e.target.value.trim()); }});
let searchDebounce=null;
document.getElementById("search").addEventListener("input",e=>{
  clearTimeout(searchDebounce);
  searchDebounce=setTimeout(()=>{
    if(e.target.value.trim().length>=3 && document.getElementById("netResultsWrap").style.display==="none"){
      // no auto, solo hint
      document.getElementById("searchHint").style.display="block";
      document.getElementById("searchHint").textContent="Presiona 'BUSCAR EN INTERNET' o Enter para buscar '"+e.target.value+"' afuera";
    }
  },600);
});

// Crear platillo bindings
document.getElementById("btnOpenCreate").addEventListener("click",()=>{
  createDraftIngs=[]; createPorciones=2;
  document.getElementById("createPorVal").textContent="2";
  document.getElementById("createName").value="";
  document.getElementById("createImg").value="";
  document.getElementById("createTiempo").value="20 min";
  document.getElementById("createCat").value="comida";
  renderCreateList();
  document.getElementById("createDishDialog").showModal();
});
document.getElementById("createPorInc").addEventListener("click",()=>{ createPorciones=Math.min(12,createPorciones+1); document.getElementById("createPorVal").textContent=createPorciones;});
document.getElementById("createPorDec").addEventListener("click",()=>{ createPorciones=Math.max(1,createPorciones-1); document.getElementById("createPorVal").textContent=createPorciones;});
document.getElementById("btnCreateAddIng").addEventListener("click",()=>{
  const n=document.getElementById("createIngName").value.trim();
  const c=parseFloat(document.getElementById("createIngQty").value)||0;
  const u=document.getElementById("createIngUnit").value;
  const cat=document.getElementById("createIngCat").value;
  if(!n) return alert("📝 Ingresa el nombre del ingrediente");
  createDraftIngs.push({nombre:n, cantidad:c||1, unidad:u, cat});
  document.getElementById("createIngName").value=""; document.getElementById("createIngQty").value="";
  renderCreateList();
});
document.getElementById("btnCreateCancel").addEventListener("click",()=> document.getElementById("createDishDialog").close());
document.getElementById("btnCreateSave").addEventListener("click",()=>{
  const nombre=document.getElementById("createName").value.trim();
  if(!nombre) return alert("🍲 Asigna un nombre a tu platillo");
  if(!createDraftIngs.length) return alert("➕ Agrega al menos un ingrediente para guardar tu platillo");
  const newDish={
    id: Date.now(),
    nombre,
    categoria: document.getElementById("createCat").value,
    tiempo: document.getElementById("createTiempo").value || "20 min",
    porciones: createPorciones,
    veg: true,
    img: document.getElementById("createImg").value.trim() || "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=600",
    ingredientes: [...createDraftIngs],
    origen: "custom"
  };
  customDishes.push(newDish);
  saveCustom();
  document.getElementById("createDishDialog").close();
  // si veníamos desde Mi Semana, asignar directo
  if(pendingSlot){
    // usar el id recién creado
    netDishes = netDishes.filter(x=> x.id !== newDish.id);
    assignDishToPendingSlot(newDish.id);
    renderAll();
    return;
  }
  renderAll();
  alert("'"+nombre+"' creado y agregado a tu colección.");
});
