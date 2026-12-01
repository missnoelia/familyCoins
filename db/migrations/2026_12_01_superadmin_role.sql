-- Normalize existing installs to the backend's canonical administrator role.
-- Safe to execute more than once.
UPDATE usuarios
SET rol = 'superadmin'
WHERE LOWER(rol) = 'admin';
