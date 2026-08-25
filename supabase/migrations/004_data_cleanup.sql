-- 004_data_cleanup: corrige datos sembrados vía web (kiwilimón) que quedaron con categoria NULL
-- y elimina filas de receta_ingredientes que en realidad son pasos de texto.
-- Ejecutar en Supabase SQL Editor después de 003_seed_scraped.sql
-- Idempotente y seguro (solo corrige, no borra recetas).

-- 1) Normaliza ingredientes sin categoría (inferida por nombre, similar a normalizeIngCategoria en app.js)
UPDATE ingredientes SET categoria = 'Proteína'
WHERE categoria IS NULL
  AND nombre ~* '(pollo|res|cerdo|carne|pavo|pescado|salm[oó]n|camar[oó]n|huevo|at[uú]n|chorizo|tocino|jam[oó]n|bistec|arrachera|pechuga)';

UPDATE ingredientes SET categoria = 'Lácteos'
WHERE categoria IS NULL
  AND nombre ~* '(queso|leche|crema|yogur|mantequilla|mozzarella|parmesan|feta|oaxaca|panela)';

UPDATE ingredientes SET categoria = 'Abarrotes'
WHERE categoria IS NULL
  AND nombre ~* '(harina|az[uú]car|arroz|frijol|aceite|miel|pasta|totopo|tortilla|tostada|pan|avena|achiote|or[eé]gano|comino|canela)';

-- fallback: lo que quede NULL -> Verduras (la mayoría de sembrados kiwilimón eran verduras reales)
UPDATE ingredientes SET categoria = 'Verduras'
WHERE categoria IS NULL;

-- 2) Normaliza unidades comunes ("kilos"/"gramos"/"mililitros" etc. -> forma corta usada por la app)
-- No cambia cantidad, solo unidad_medida para que la lista se vea homogénea
UPDATE receta_ingredientes SET unidad_medida = 'kg'
WHERE lower(unidad_medida) IN ('kilos','kilo','kilogramos','kilogramo');

UPDATE receta_ingredientes SET unidad_medida = 'g'
WHERE lower(unidad_medida) IN ('gramos','gramo','gr','gr.');

UPDATE receta_ingredientes SET unidad_medida = 'l'
WHERE lower(unidad_medida) IN ('litros','litro','lts','lt') AND lower(unidad_medida) NOT LIKE '%mililitro%';

UPDATE receta_ingredientes SET unidad_medida = 'ml'
WHERE lower(unidad_medida) IN ('mililitros','mililitro');

UPDATE receta_ingredientes SET unidad_medida = 'pzas'
WHERE lower(unidad_medida) IN ('piezas','pieza');

UPDATE receta_ingredientes SET unidad_medida = 'pza'
WHERE lower(unidad_medida) IN ('pieza') AND unidad_medida = 'pieza';

-- 3) Elimina filas que son pasos de preparación colados como ingredientes
-- Criterio: nombre del ingrediente > 55 caracteres (todos los ingredientes reales son cortos)
-- o empieza con verbos de paso ("Asar", "Cuece", "Por último", etc.)
DELETE FROM receta_ingredientes
WHERE ingrediente_id IN (
  SELECT id FROM ingredientes
  WHERE length(nombre) > 55
     OR nombre ~* '^(asar|cuece|por [uú]ltimo|en una olla|cuando est[eé]|deja que|adorn(a|e)|moler|reservar|echuga orejona|ibras de)'
);

-- Limpia también ingredientes huérfanos creados solo para esos pasos (si quedaron sin receta)
DELETE FROM ingredientes
WHERE length(nombre) > 55
  AND id NOT IN (SELECT ingrediente_id FROM receta_ingredientes)
  AND nombre ~* '^(asar|cuece|por [uú]ltimo|en una olla|cuando est[eé]|deja que|adorn(a|e)|moler|reservar)';

-- 4) Verificación (ejecuta manualmente después para confirmar):
-- SELECT categoria, count(*) FROM ingredientes GROUP BY categoria;
-- SELECT r.titulo, count(ri.*) AS ingredientes FROM recetas r LEFT JOIN receta_ingredientes ri ON ri.receta_id=r.id GROUP BY r.id ORDER BY ingredientes DESC;
