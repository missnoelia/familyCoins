<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/bootstrap.php';

api_metodo(['POST']);

$datos = api_datos();
$clave = strtolower(api_texto(
    $datos['clave'] ?? $datos['item_clave'] ?? $datos['item_id'] ?? $datos['item'] ?? '',
    40
));

if ($clave === '') {
    api_error(400, 'Debes indicar el artículo que quieres comprar.');
}

try {
    $usuario = api_exigir_pareja();
    $db = api_db();

    $resultado = (new Garden($db))->comprar((int) $usuario['id'], $clave);

    api_responder(201, [
        'success' => true,
        'message' => '¡Habéis comprado ' . $resultado['item']['nombre'] . '!',
        'data' => $resultado['estado'],
        'item' => $resultado['item'],
        'saldo' => $resultado['saldo'],
    ]);
} catch (PDOException $e) {
    error_log('FamilyCoins jardin_comprar: ' . $e->getMessage());
    api_error(500, 'No se ha podido completar la compra.');
}
