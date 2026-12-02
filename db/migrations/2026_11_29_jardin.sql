-- Migración: jardín, inventario compartido y título de aniversario.
-- Pensada para una base de datos que ya tiene el esquema anterior.
-- Es idempotente: se puede ejecutar más de una vez sin duplicar datos.

ALTER TABLE parejas
    ADD COLUMN IF NOT EXISTS titulo_aniversario VARCHAR(100) NULL
    AFTER fecha_aniversario;

-- El CHECK original está declarado a nivel de columna y MariaDB 10.4 no lo
-- elimina con DROP CONSTRAINT. Redefinir la columna sin el CHECK lo quita y
-- conserva las restricciones de tabla. Después se añade el CHECK de tabla con
-- el origen "jardin" solo si aún no existe, para que sea idempotente.
ALTER TABLE eventos MODIFY origen VARCHAR(20) NOT NULL DEFAULT 'manual';

SET @add_origen = (
    SELECT IF(
        COUNT(*) = 0,
        'ALTER TABLE eventos ADD CONSTRAINT eventos_origen_check CHECK (origen IN (''manual'', ''tienda'', ''tarea'', ''bono'', ''planta'', ''jardin''))',
        'DO 0'
    )
    FROM information_schema.CHECK_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE()
      AND TABLE_NAME = 'eventos'
      AND CONSTRAINT_NAME = 'eventos_origen_check'
);
PREPARE stmt_add_origen FROM @add_origen;
EXECUTE stmt_add_origen;
DEALLOCATE PREPARE stmt_add_origen;

CREATE TABLE IF NOT EXISTS jardin_items (
    clave       VARCHAR(40) PRIMARY KEY,
    tipo        VARCHAR(20) NOT NULL CHECK (tipo IN ('planta', 'decoracion')),
    nombre      VARCHAR(100) NOT NULL,
    descripcion VARCHAR(255),
    emoji       VARCHAR(16) NOT NULL,
    precio      INTEGER NOT NULL DEFAULT 0 CHECK (precio >= 0),
    activo      BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pareja_inventario (
    id              INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    pareja_id       INTEGER NOT NULL REFERENCES parejas(id) ON DELETE CASCADE,
    item_clave      VARCHAR(40) NOT NULL REFERENCES jardin_items(clave),
    comprado_por_id INTEGER NOT NULL REFERENCES usuarios(id),
    evento_id       INTEGER UNIQUE REFERENCES eventos(id),
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (pareja_id, item_clave)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX IF NOT EXISTS idx_pareja_inventario_pareja
    ON pareja_inventario (pareja_id, created_at);

INSERT INTO jardin_items (clave, tipo, nombre, descripcion, emoji, precio) VALUES
('tulip',      'planta',     'Tulipán',   'Alegre y delicado',                        '🌷', 0),
('sunflower',  'planta',     'Girasol',   'Siempre busca la luz',                     '🌻', 35),
('monstera',   'planta',     'Monstera',  'Verde y resistente',                       '🪴', 0),
('cactus',     'planta',     'Cactus',    'Pequeño pero fuerte',                      '🌵', 25),
('rose',       'planta',     'Rosal',     'Un clásico del jardín',                    '🌹', 45),
('cherry',     'planta',     'Cerezo',    'Florece en primavera',                     '🌸', 60),
('seedling',   'planta',     'Brote',     'Todo empieza aquí',                        '🌱', 0),
('helecho',    'planta',     'Helecho',   'Verde y tranquilo, prospera con cuidados', '🌿', 30),
('suculenta',  'planta',     'Suculenta', 'Pequeña pero llena de vida',               '🪷', 20),
('flower-pot', 'decoracion', 'Maceta bonita', 'Una maceta para decorar vuestro jardín', '🪴', 20),
('butterfly',  'decoracion', 'Mariposa',  'Una visitante para vuestro jardín',        '🦋', 15),
('rainbow',    'decoracion', 'Arcoíris',  'Un toque de color',                        '🌈', 30),
('fountain',   'decoracion', 'Fuente',    'Una fuente para vuestro rincón verde',     '⛲', 50)
ON DUPLICATE KEY UPDATE
    tipo = VALUES(tipo),
    nombre = VALUES(nombre),
    descripcion = VALUES(descripcion),
    emoji = VALUES(emoji),
    precio = VALUES(precio),
    activo = TRUE;
