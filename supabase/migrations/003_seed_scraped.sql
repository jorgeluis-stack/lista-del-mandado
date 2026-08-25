-- Generado automáticamente por scripts/seed-from-web.js
-- 2026-08-24T18:31:55.406Z — 2 receta(s) desde scraping ld+json / kiwilimon embebido
-- Ejecuta en Supabase SQL Editor (no necesita .env)

-- ===== Mole Poblano (https://www.kiwilimon.com/receta/pollo-y-carne/mole-poblano) =====
INSERT INTO regiones (nombre, descripcion) VALUES ('Puebla', 'Región inferida scraping') ON CONFLICT (nombre) DO NOTHING;
INSERT INTO categorias (nombre) VALUES ('Moles') ON CONFLICT (nombre) DO NOTHING;
INSERT INTO recetas (titulo, historia_origen, tiempo_preparacion_min, dificultad, region_id, categoria_id, imagen_url, porciones) 
SELECT 'Mole Poblano', 'Esta receta típica de Puebla se dice que fue creada en el siglo XVII y constaba de mas de 100 ingredientes. Hoy en día, existen versiones más simplificadas pero igual de deliciosas.', 30, 'Intermedio', 
  (SELECT id FROM regiones WHERE nombre='Puebla' LIMIT 1),
  (SELECT id FROM categorias WHERE nombre='Moles' LIMIT 1),
  'https://cdn7.kiwilimon.com/recetaimagen/19491.jpg', 10
WHERE NOT EXISTS (SELECT 1 FROM recetas WHERE titulo='Mole Poblano');
UPDATE recetas SET historia_origen=COALESCE('Esta receta típica de Puebla se dice que fue creada en el siglo XVII y constaba de mas de 100 ingredientes. Hoy en día, existen versiones más simplificadas pero igual de deliciosas.', historia_origen), tiempo_preparacion_min=COALESCE(30, tiempo_preparacion_min), imagen_url=COALESCE('https://cdn7.kiwilimon.com/recetaimagen/19491.jpg', imagen_url) WHERE titulo='Mole Poblano';

INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Pavo, una pieza', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Pavo, una pieza'), 4, 'kilos', '4 kilos de pavo, una pieza'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Agua', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Agua'), 4, 'litros', '4 litros de agua'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Ajo', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Ajo'), 4, 'dientes', '4 dientes de ajo'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Cebolla', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Cebolla'), 0.5, NULL, '1/2 cebolla'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Sal', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Sal'), 1, 'cucharada', '1 cucharada de sal'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Aceite', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Aceite'), 150, 'mililitros', '150 mililitros de aceite'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Chile ancho, desvenados y sin semillas', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Chile ancho, desvenados y sin semillas'), 220, 'gramos', '220 gramos de chile ancho, desvenados y sin semillas'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Chile pasilla, desvenados y sin semillas', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Chile pasilla, desvenados y sin semillas'), 90, 'gramos', '90 gramos de chile pasilla, desvenados y sin semillas'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Chile mulato, desvenado y sin semilla', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Chile mulato, desvenado y sin semilla'), 315, 'gramos', '315 gramos de chile mulato, desvenado y sin semilla'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Chiles chipotles', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Chiles chipotles'), 4, NULL, '4 chiles chipotles'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Jitomate', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Jitomate'), 0.75, 'kilo', '3/4 kilo de jitomate'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Cebolla, picada', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Cebolla, picada'), 1, NULL, '1 cebolla, picada'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Ajo', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Ajo'), 10, 'dientes', '10 dientes de ajo'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Almendra', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Almendra'), 150, 'gramos', '150 gramos de almendra'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Cacahuate, pelados', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Cacahuate, pelados'), 100, 'gramos', '100 gramos de cacahuate, pelados'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Clavos de olor', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Clavos de olor'), 8, NULL, '8 clavos de olor'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Ranos de pimienta negra', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Ranos de pimienta negra'), 4, 'g', '4 granos de pimienta negra'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Rama de raja de canela, de 4 cm', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Rama de raja de canela, de 4 cm'), 1, NULL, '1 rama de raja de canela, de 4 cm'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Semilla de anís', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Semilla de anís'), 0.5, 'cucharadita', '1/2 cucharadita de semilla de anís'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Uva pasa, sin semilla', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Uva pasa, sin semilla'), 90, 'gramos', '90 gramos de uva pasa, sin semilla'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Azúcar', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Azúcar'), 1, 'cucharada', '1 cucharada de azúcar'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Sal', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Sal'), 2, 'cucharadas', '2 cucharadas de sal'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Ajonjolí', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Ajonjolí'), 0.5, 'taza', '1/2 taza de ajonjolí'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Asar los chiles chipotle y los tomates. Pelar los tomates y molerlos con los chiles chipotle. Reservar.', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Asar los chiles chipotle y los tomates. Pelar los tomates y molerlos con los chiles chipotle. Reservar.'), NULL, NULL, 'Asar los chiles chipotle y los tomates. Pelar los tomates y molerlos con los chiles chipotle. Reservar.'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Ibras de pavo, una pieza', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), (SELECT id FROM ingredientes WHERE nombre='Ibras de pavo, una pieza'), 8.8, 'l', '8 4/5 libras de pavo, una pieza'
ON CONFLICT DO NOTHING;

DELETE FROM pasos_preparacion WHERE receta_id=(SELECT id FROM recetas WHERE titulo='Mole Poblano');
INSERT INTO pasos_preparacion (receta_id, numero_paso, instruccion) SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), 1, 'En una olla grande, poner el pavo en cuatro piezas, el agua, 4 dientes de ajo, la cebolla y la sal. Cuando compience a hervir, tapar y cocer a fuego lento durante 1 hora o hasta que el pavo este tierno. Escurrir y reservar el caldo.';
INSERT INTO pasos_preparacion (receta_id, numero_paso, instruccion) SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), 2, 'Para hacer el mole, calentar 2 cucharadas de aceite en sartén, añadir los chiles anchos, pasilla y multados. Saltear de 1 a 2 minutos. Pasarlos a un recipiente y dejarlosremojando en agua caliente durante 30 minutos. Escurrir los chiles y molerlos, reservar.';
INSERT INTO pasos_preparacion (receta_id, numero_paso, instruccion) SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), 3, 'Asar los chiles chipotle y los tomates. Pelar los tomates y molerlos con los chiles chipotle. Reservar.';
INSERT INTO pasos_preparacion (receta_id, numero_paso, instruccion) SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), 4, 'En el mismo aceite que se saltearon los chiles, acitronar la cebolla y los 10 dientes de ajo hasta que estén transparentes. Hacerlos puré. Saltear las almendras durante 5 minutos en el mismo aceite. Añadir los cacahuates, los clavos, la pimienta, la canela, y las semillas de anís. Saltear durante 3 minutos mas. Moler todo junto con las pasas.';
INSERT INTO pasos_preparacion (receta_id, numero_paso, instruccion) SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), 5, 'Calentar la taza de aceite en una cacerola grande. Agregar todos los ingredientes previamente molidos y cocer durante 5 minutos, moviendo constantemente. Añadir el chocolate, el azúcar y seguir moviendo. Cuando la mezcla hierva, añadir 1 litro del caldo de pavo. Tapar y seguir cociendo a fuego lento durante 20 minutos. Agregar la sal. (Si la salsa esta demasiado espesa, añadir más caldo).';
INSERT INTO pasos_preparacion (receta_id, numero_paso, instruccion) SELECT (SELECT id FROM recetas WHERE titulo='Mole Poblano'), 6, 'Agregar las piezas de pavo, tapar y cocer a fuego medio durante 10 minutos. Mientras tanto, tostar el ajonjolí en un sartén a fuego medio hasta que adquiera un tono dorado.';

-- ===== Enchiladas Verdes (https://www.kiwilimon.com/receta/botanas/enchiladas-verdes) =====
INSERT INTO categorias (nombre) VALUES ('Antojitos') ON CONFLICT (nombre) DO NOTHING;
INSERT INTO recetas (titulo, historia_origen, tiempo_preparacion_min, dificultad, region_id, categoria_id, imagen_url, porciones) 
SELECT 'Enchiladas Verdes', 'Una de las comidas que más se antojan en este mes de septiembre, es la comida tradicional mexicana, rica en sabores y colores. La receta de enchiladas verdes que aquí te presentamos es fácil de hacer, rápida y muy económica. Aquí aprenderás el cómo hacer enchiladas verdes con pollo. ', NULL, 'Intermedio', 
  NULL,
  (SELECT id FROM categorias WHERE nombre='Antojitos' LIMIT 1),
  'https://cdn7.kiwilimon.com/recetaimagen/18367.jpg', 5
WHERE NOT EXISTS (SELECT 1 FROM recetas WHERE titulo='Enchiladas Verdes');
UPDATE recetas SET historia_origen=COALESCE('Una de las comidas que más se antojan en este mes de septiembre, es la comida tradicional mexicana, rica en sabores y colores. La receta de enchiladas verdes que aquí te presentamos es fácil de hacer, rápida y muy económica. Aquí aprenderás el cómo hacer enchiladas verdes con pollo. ', historia_origen), tiempo_preparacion_min=COALESCE(NULL, tiempo_preparacion_min), imagen_url=COALESCE('https://cdn7.kiwilimon.com/recetaimagen/18367.jpg', imagen_url) WHERE titulo='Enchiladas Verdes';

INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Pechuga de pollo, o maciza de cerdo', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Pechuga de pollo, o maciza de cerdo'), 0.5, 'kilo', '1/2 kilo de pechuga de pollo, o maciza de cerdo'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Cebolla', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Cebolla'), 0.5, NULL, '1/2 cebolla'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Chiles serranos', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Chiles serranos'), 2, NULL, '2 chiles serranos'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Tomates verdes', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Tomates verdes'), 7, NULL, '7 tomates verdes'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Ajo', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Ajo'), 1, 'diente', '1 diente de ajo'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Rama de cilantro fresco, desinfectado', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Rama de cilantro fresco, desinfectado'), 1, NULL, '1 rama de cilantro fresco, desinfectado'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Echuga orejona', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Echuga orejona'), 1, 'l', '1 lechuga orejona'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Queso fresco', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Queso fresco'), 1, NULL, '1 queso fresco'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Tortillas', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Tortillas'), 16, NULL, '16 tortillas'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Aceite vegetal', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Aceite vegetal'), NULL, NULL, ' aceite vegetal'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Sal', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Sal'), 1, 'pizca', '1 pizca de sal'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Crema ácida', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Crema ácida'), 0.25, 'taza', '1/4 taza de crema ácida'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Cuece el pollo con la cebolla y la sal en agua hirviendo. Cuando esté cocida deja que enfríe un poco y desmenúzalo.\r\n', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Cuece el pollo con la cebolla y la sal en agua hirviendo. Cuando esté cocida deja que enfríe un poco y desmenúzalo.\r\n'), NULL, NULL, 'Cuece el pollo con la cebolla y la sal en agua hirviendo. Cuando esté cocida deja que enfríe un poco y desmenúzalo.\r\n'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('En una olla aparte, cuece los tomates y los chiles serranos durante 5 minutos en agua hirviendo.\r\n', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='En una olla aparte, cuece los tomates y los chiles serranos durante 5 minutos en agua hirviendo.\r\n'), NULL, NULL, 'En una olla aparte, cuece los tomates y los chiles serranos durante 5 minutos en agua hirviendo.\r\n'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Por último, adorna con la lechuga, el queso fresco desmoronado o rallado, cebolla, cilantro y crema al gusto.\r\n', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Por último, adorna con la lechuga, el queso fresco desmoronado o rallado, cebolla, cilantro y crema al gusto.\r\n'), NULL, NULL, 'Por último, adorna con la lechuga, el queso fresco desmoronado o rallado, cebolla, cilantro y crema al gusto.\r\n'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Ibras de pechuga de pollo, o maciza de cerdo', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Ibras de pechuga de pollo, o maciza de cerdo'), 1.1, 'l', '1 1/10 libras de pechuga de pollo, o maciza de cerdo'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Cebolla', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Cebolla'), 0.5, NULL, '1/2 cebolla'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Chiles serranos', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Chiles serranos'), 2, NULL, '2 chiles serranos'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Tomates verdes', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Tomates verdes'), 7, NULL, '7 tomates verdes'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Ajo', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Ajo'), 1, 'diente', '1 diente de ajo'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Rama de cilantro fresco, desinfectado', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Rama de cilantro fresco, desinfectado'), 1, NULL, '1 rama de cilantro fresco, desinfectado'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Echuga orejona', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Echuga orejona'), 1, 'l', '1 lechuga orejona'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Queso fresco', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Queso fresco'), 1, NULL, '1 queso fresco'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Tortillas', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Tortillas'), 16, NULL, '16 tortillas'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Aceite vegetal', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Aceite vegetal'), NULL, NULL, 'aceite vegetal'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Sal', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Sal'), 1, 'pizca', '1 pizca de sal'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Onzas líquidas de crema ácida', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Onzas líquidas de crema ácida'), 2.11, NULL, '2.11 onzas líquidas de crema ácida'
ON CONFLICT DO NOTHING;
INSERT INTO ingredientes (nombre, es_autoctono) VALUES ('Pechuga de pollo, o maciza de cerdo', TRUE) ON CONFLICT (nombre) DO NOTHING;
INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad_medida, notas)
SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), (SELECT id FROM ingredientes WHERE nombre='Pechuga de pollo, o maciza de cerdo'), 1.98, 'tazas', '1.98 tazas de pechuga de pollo, o maciza de cerdo'
ON CONFLICT DO NOTHING;

DELETE FROM pasos_preparacion WHERE receta_id=(SELECT id FROM recetas WHERE titulo='Enchiladas Verdes');
INSERT INTO pasos_preparacion (receta_id, numero_paso, instruccion) SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), 1, 'Cuece el pollo con la cebolla y la sal en agua hirviendo. Cuando esté cocida deja que enfríe un poco y desmenúzalo.\r\n';
INSERT INTO pasos_preparacion (receta_id, numero_paso, instruccion) SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), 2, 'En una olla aparte, cuece los tomates y los chiles serranos durante 5 minutos en agua hirviendo.\r\n';
INSERT INTO pasos_preparacion (receta_id, numero_paso, instruccion) SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), 3, 'En la licuadora, licua los tomates hervidos, los chiles serranos, los chiles poblanos, el ajo, el cilantro y sazona con sal.\r\n';
INSERT INTO pasos_preparacion (receta_id, numero_paso, instruccion) SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), 4, 'Calienta un poco de aceite en una sartén, y por éste, pasa las tortillas (que deben estar recién hechas, o recién recalentadas) por los dos lados. Rellénala con el pollo (1 o 2 cucharadas serán suficientes) y enróllalas. Ve acomodándolas en los platos en las que servirás las enchiladas. Sirve un poco de salsa sobre las enchiladas.';
INSERT INTO pasos_preparacion (receta_id, numero_paso, instruccion) SELECT (SELECT id FROM recetas WHERE titulo='Enchiladas Verdes'), 5, 'Por último, adorna con la lechuga, el queso fresco desmoronado o rallado, cebolla, cilantro y crema al gusto.\r\n';

