-- Migración: normaliza roles antiguos para que coincidan con el backend.
-- Puede ejecutarse varias veces sin alterar roles ya normalizados.

UPDATE usuarios SET rol = 'superadmin' WHERE LOWER(rol) = 'admin';
UPDATE usuarios SET rol = 'usuario' WHERE LOWER(rol) = 'miembro';
