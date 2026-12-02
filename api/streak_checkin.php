<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/bootstrap.php';

api_metodo(['POST']);

try {
    $usuario = api_exigir_pareja();
    $db = api_db();

    $resultado = (new Streak($db))->registrarEntrada((int) $usuario['id']);

    if (!$resultado['registrada']) {
        $mensaje = 'Ya has cuidado tu planta hoy.';
    } elseif ($resultado['completado_ahora']) {
        $mensaje = '¡Habéis cuidado el jardín juntos! Racha de pareja: '
            . $resultado['racha_actual'] . '.';
    } elseif ($resultado['completado_hoy']) {
        $mensaje = '¡Has cuidado tu planta! El día ya estaba completo para los dos.';
    } else {
        $mensaje = '¡Has cuidado tu planta! Tu racha individual es de '
            . $resultado['mi_racha_actual'] . ' días. Falta que tu pareja cuide la suya.';
    }

    api_responder(200, [
        'success' => true,
        'message' => $mensaje,
        'data' => $resultado,
    ]);
} catch (PDOException $e) {
    error_log('FamilyCoins streak_checkin: ' . $e->getMessage());
    api_error(500, 'No se ha podido registrar la entrada.');
}
