<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/bootstrap.php';

api_metodo(['POST']);

$datos = api_datos();

try {
    $usuario = api_exigir_pareja();
    $db = api_db();
    $coupleModel = new Couple($db);
    $parejaActual = $coupleModel->getParejaDeUsuario((int) $usuario['id']);

    if ($parejaActual === null) {
        api_error(404, 'No se ha encontrado la pareja.');
    }

    $fecha = $parejaActual['fecha_aniversario'];
    $titulo = $parejaActual['titulo_aniversario'];
    $actualizarTitulo = false;

    if (array_key_exists('fecha_aniversario', $datos)) {
        if ($datos['fecha_aniversario'] === '' || $datos['fecha_aniversario'] === null) {
            $fecha = null;
        } else {
            $fecha = api_fecha(api_texto($datos['fecha_aniversario'], 10));

            if ($fecha === null) {
                api_error(400, 'La fecha de aniversario no es válida.');
            }
        }
    }

    if (array_key_exists('titulo', $datos)) {
        $actualizarTitulo = true;
        $titulo = api_texto($datos['titulo'], 100);
    }

    $pareja = $coupleModel->actualizarAniversario(
        (int) $usuario['id'],
        $fecha,
        $titulo,
        $actualizarTitulo
    );

    api_responder(200, [
        'success' => true,
        'message' => 'Aniversario actualizado correctamente.',
        'data' => $pareja,
    ]);
} catch (PDOException $e) {
    error_log('FamilyCoins pareja_aniversario: ' . $e->getMessage());
    api_error(500, 'No se ha podido guardar la fecha de aniversario.');
}
