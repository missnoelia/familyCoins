<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/bootstrap.php';

api_metodo(['GET']);

try {
    $usuario = api_exigir_pareja();
    $db = api_db();
    $pareja = (new Couple($db))->getParejaDeUsuario((int) $usuario['id']);

    if ($pareja === null) {
        api_error(404, 'No se ha encontrado la pareja.');
    }

    $garden = new Garden($db);
    $inventario = $garden->getInventario((int) $pareja['id']);

    api_responder(200, [
        'success' => true,
        'data' => [
            'pareja_id' => (int) $pareja['id'],
            'inventario' => $inventario,
            'comprados' => array_map(
                static fn (array $item): string => (string) $item['item_clave'],
                $inventario
            ),
            'total' => count($inventario),
        ],
    ]);
} catch (PDOException $e) {
    error_log('FamilyCoins inventario: ' . $e->getMessage());
    api_error(500, 'No se ha podido consultar el inventario.');
}
