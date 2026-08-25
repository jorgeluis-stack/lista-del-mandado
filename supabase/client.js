import { createClient } from '@supabase/supabase-js';

// Supabase JS para frontend (requiere que ejecutes 002_api_extensions.sql para RLS SELECT público)
// Configura en .env: SUPABASE_URL y SUPABASE_ANON_KEY, o inyecta via window.__ENV__
const SUPABASE_URL = (typeof process !== 'undefined' && process.env?.SUPABASE_URL) || (typeof window !== 'undefined' && window.__SUPABASE_URL) || '';
const SUPABASE_ANON_KEY = (typeof process !== 'undefined' && process.env?.SUPABASE_ANON_KEY) || (typeof window !== 'undefined' && window.__SUPABASE_ANON_KEY) || '';

export const supabase = SUPABASE_URL && SUPABASE_ANON_KEY ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

export async function fetchRecetasAPI({ region, categoria, search } = {}) {
  if (supabase) {
    let q = supabase.from('recetas').select('*, regiones(nombre), categorias(nombre)');
    // filtros opcionales se pueden hacer en cliente si RLS es simple
    const { data, error } = await q;
    if (error) throw error;
    return data;
  }
  // fallback REST de nuestra API Express
  const params = new URLSearchParams();
  if (region) params.set('region', region);
  if (categoria) params.set('categoria', categoria);
  if (search) params.set('search', search);
  const res = await fetch(`/api/recetas?${params}`);
  if (!res.ok) throw new Error('Error fetching recetas');
  return res.json();
}
