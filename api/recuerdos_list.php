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

    $paginacion = api_paginacion(50, 200);
    $recuerdos = (new Memory($db))->getAll((int) $pareja['id']);
    $total = count($recuerdos);
    $pagina = array_slice($recuerdos, $paginacion['offset'], $paginacion['limite']);

    $respuesta = api_paginado($pagina, $total, $paginacion);
    $respuesta['meta'] = [
        'total' => $total,
    ];

    api_responder(200, $respuesta);
} catch (PDOException $e) {
    error_log('FamilyCoins recuerdos_list: ' . $e->getMessage());
    api_error(500, 'No se han podido consultar los recuerdos.');
}
