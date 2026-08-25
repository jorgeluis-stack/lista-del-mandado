-- 002_api_extensions: columnas para frontend + RLS + datos receta_ingredientes Cochinita
-- Ejecutar en SQL Editor después de 001

-- Columnas opcionales para que la API sea compatible con app.js DISHES (imagen, porciones, veg)
ALTER TABLE recetas ADD COLUMN IF NOT EXISTS imagen_url TEXT;
ALTER TABLE recetas ADD COLUMN IF NOT EXISTS porciones INT DEFAULT 2;
ALTER TABLE recetas ADD COLUMN IF NOT EXISTS es_veg BOOLEAN DEFAULT FALSE;

-- Si quieres categorizar ingredientes como en frontend (Verduras/Proteína/Abarrotes/Lácteos)
ALTER TABLE ingredientes ADD COLUMN IF NOT EXISTS categoria TEXT CHECK (categoria IN ('Verduras','Proteína','Abarrotes','Lácteos'));

-- Actualizar seed existente con datos útiles
UPDATE recetas SET imagen_url = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&q=80', porciones = 4, es_veg = false WHERE titulo='Cochinita Pibil Tradicional';
UPDATE ingredientes SET categoria = 'Proteína' WHERE nombre='Carne de cerdo (Pierna / Espaldilla)';
UPDATE ingredientes SET categoria = 'Abarrotes' WHERE nombre IN ('Pasta de Achiote','Naranja agria','Oregano yucateco');
UPDATE ingredientes SET categoria = 'Verduras' WHERE nombre IN ('Chile habanero','Hojas de plátano');

-- Mapear ingredientes a Cochinita (para que /api/lista funcione). Idempotente.
WITH r AS (SELECT id FROM recetas WHERE titulo='Cochinita Pibil Tradicional')
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT r.id, i.id, v.cantidad, v.unidad, v.notas
FROM r, (VALUES
  ((SELECT id FROM ingredientes WHERE nombre='Carne de cerdo (Pierna / Espaldilla)'), 1000, 'g', 'cortada en trozos'),
  ((SELECT id FROM ingredientes WHERE nombre='Pasta de Achiote'), 100, 'g', NULL),
  ((SELECT id FROM ingredientes WHERE nombre='Naranja agria'), 250, 'ml', 'jugo (o 3 naranjas + limón)'),
  ((SELECT id FROM ingredientes WHERE nombre='Chile habanero'), 2, 'pzas', 'opcional'),
  ((SELECT id FROM ingredientes WHERE nombre='Hojas de plátano'), 3, 'pzas', 'para envolver'),
  ((SELECT id FROM ingredientes WHERE nombre='Oregano yucateco'), 5, 'g', NULL)
) AS v(id, cantidad, unidad, notas)
JOIN ingredientes i ON i.id=v.id
ON CONFLICT DO NOTHING;

-- Pasos Cochinita
WITH r AS (SELECT id FROM recetas WHERE titulo='Cochinita Pibil Tradicional')
INSERT INTO pasos_preparacion (receta_id, numero_paso, instruccion)
SELECT r.id, v.n, v.txt FROM r, (VALUES
  (1, 'Marina la carne con achiote disuelto en jugo de naranja agria, sal y orégano 4h o toda la noche.'),
  (2, 'Envuelve en hojas de plátano y hornea 3.5h a 160°C (o en olla exprés 90 min) hasta que se deshebre.'),
  (3, 'Deshebra, baña con sus jugos, sirve con cebolla morada encurtida y chile habanero.')) AS v(n, txt)
WHERE NOT EXISTS (SELECT 1 FROM pasos_preparacion p WHERE p.receta_id=r.id)
ON CONFLICT DO NOTHING;

-- RLS: lectura pública para la app (anon puede leer)
ALTER TABLE regiones ENABLE ROW LEVEL SECURITY;
ALTER TABLE categorias ENABLE ROW LEVEL SECURITY;
ALTER TABLE recetas ENABLE ROW LEVEL SECURITY;
ALTER TABLE ingredientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE receta_ingredientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE pasos_preparacion ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname='allow_read_regiones') THEN
    CREATE POLICY allow_read_regiones ON regiones FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname='allow_read_categorias') THEN
    CREATE POLICY allow_read_categorias ON categorias FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname='allow_read_recetas') THEN
    CREATE POLICY allow_read_recetas ON recetas FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname='allow_read_ingredientes') THEN
    CREATE POLICY allow_read_ingredientes ON ingredientes FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname='allow_read_receta_ingredientes') THEN
    CREATE POLICY allow_read_receta_ingredientes ON receta_ingredientes FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname='allow_read_pasos') THEN
    CREATE POLICY allow_read_pasos ON pasos_preparacion FOR SELECT USING (true);
  END IF;
END $$;
