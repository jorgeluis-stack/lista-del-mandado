-- 1. Regiones / Estados
CREATE TABLE IF NOT EXISTS regiones (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre TEXT NOT NULL UNIQUE,
    descripcion TEXT
);

-- 2. Categorías
CREATE TABLE IF NOT EXISTS categorias (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre TEXT NOT NULL UNIQUE
);

-- 3. Recetas
CREATE TABLE IF NOT EXISTS recetas (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    titulo TEXT NOT NULL,
    historia_origen TEXT,
    tiempo_preparacion_min INT,
    dificultad TEXT CHECK (dificultad IN ('Fácil', 'Intermedio', 'Avanzado', 'Tradicional/Complejo')),
    region_id BIGINT REFERENCES regiones(id),
    categoria_id BIGINT REFERENCES categorias(id),
    imagen_url TEXT,
    porciones INT DEFAULT 2,
    es_veg BOOLEAN DEFAULT FALSE,
    creado_el TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. Ingredientes Auténticos
CREATE TABLE IF NOT EXISTS ingredientes (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre TEXT NOT NULL UNIQUE,
    es_autoctono BOOLEAN DEFAULT TRUE
);

-- 5. Tabla Intermedia: Receta e Ingredientes
CREATE TABLE IF NOT EXISTS receta_ingredientes (
    receta_id BIGINT REFERENCES recetas(id) ON DELETE CASCADE,
    ingrediente_id BIGINT REFERENCES ingredientes(id),
    cantidad NUMERIC,
    unidad_medida TEXT,
    notas TEXT,
    PRIMARY KEY (receta_id, ingrediente_id)
);

-- 6. Pasos de Preparación
CREATE TABLE IF NOT EXISTS pasos_preparacion (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    receta_id BIGINT REFERENCES recetas(id) ON DELETE CASCADE,
    numero_paso INT NOT NULL,
    instruccion TEXT NOT NULL
);

-- DATOS SEMILLA (SEED) AUTÉNTICOS
INSERT INTO regiones (nombre, descripcion) VALUES
('Yucatán', 'Gastronomía mestiza con fuerte presencia de la cultura maya y especias locales.'),
('Puebla', 'Cuna de la cocina barroca mexicana, caracterizada por moles complejos y chiles.'),
('Oaxaca', 'Famosa por sus siete moles, gran variedad de chiles secos y maíz nativo.')
ON CONFLICT DO NOTHING;

INSERT INTO categorias (nombre) VALUES
('Platillos Fuertes'),
('Moles'),
('Antojitos')
ON CONFLICT DO NOTHING;

INSERT INTO ingredientes (nombre, es_autoctono) VALUES
('Carne de cerdo (Pierna / Espaldilla)', FALSE),
('Pasta de Achiote', TRUE),
('Naranja agria', FALSE),
('Chile habanero', TRUE),
('Hojas de plátano', TRUE),
('Oregano yucateco', TRUE)
ON CONFLICT DO NOTHING;

-- Insertar Receta de Prueba: Cochinita Pibil
WITH reg AS (SELECT id FROM regiones WHERE nombre = 'Yucatán'),
     cat AS (SELECT id FROM categorias WHERE nombre = 'Platillos Fuertes')
INSERT INTO recetas (titulo, historia_origen, tiempo_preparacion_min, dificultad, region_id, categoria_id)
SELECT 'Cochinita Pibil Tradicional', 'Platillo mestizo yucateco de origen prehispánico, originalmente cocinado bajo tierra (pib) envuelto en hojas de plátano.', 240, 'Tradicional/Complejo', reg.id, cat.id
FROM reg, cat
ON CONFLICT DO NOTHING;
