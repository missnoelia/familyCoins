<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/bootstrap.php';

api_metodo(['GET']);

try {
    $usuario = api_usuario_actual();
    $db = api_db();
    $usuarioId = (int) $usuario['id'];
    $coupleModel = new Couple($db);
    $pareja = $coupleModel->getPartner($usuarioId);
    $parejaInfo = $coupleModel->getParejaDeUsuario($usuarioId);

    $data = [
        'usuario' => $usuario,
        'tiene_pareja' => $pareja !== null,
        'pareja' => $pareja,
        'pareja_info' => $parejaInfo,
        'saldos' => null,
        'streak' => null,
        'cuidados' => null,
        'planta' => null,
        'jardin' => null,
        'logros' => null,
        'recuerdos' => null,
        'bonos' => [],
    ];

    try {
        $data['saldos'] = (new Balance($db))->getSaldos($usuarioId);
    } catch (Throwable $e) {
        error_log('FamilyCoins dashboard saldos: ' . $e->getMessage());
    }

    if ($pareja !== null) {
        try {
            $data['streak'] = (new Streak($db))->getEstado($usuarioId);
        } catch (Throwable $e) {
            error_log('FamilyCoins dashboard racha: ' . $e->getMessage());
        }

        try {
            $data['cuidados'] = (new Streak($db))->getCuidados($usuarioId);
        } catch (Throwable $e) {
            error_log('FamilyCoins dashboard cuidados: ' . $e->getMessage());
        }

        try {
            $data['planta'] = (new Plant($db))->getEstado($usuarioId);
        } catch (Throwable $e) {
            error_log('FamilyCoins dashboard planta: ' . $e->getMessage());
        }

        try {
            $data['jardin'] = (new Garden($db))->getEstado($usuarioId);
        } catch (Throwable $e) {
            error_log('FamilyCoins dashboard jardín: ' . $e->getMessage());
        }

        try {
            $data['logros'] = (new Achievement($db))->getLogros((int) $parejaInfo['id']);
        } catch (Throwable $e) {
            error_log('FamilyCoins dashboard logros: ' . $e->getMessage());
        }

        try {
            $data['recuerdos'] = (new Memory($db))->getAll((int) $parejaInfo['id']);
        } catch (Throwable $e) {
            error_log('FamilyCoins dashboard recuerdos: ' . $e->getMessage());
        }

        try {
            $data['bonos'] = (new Bonus($db))->procesar($usuarioId);
        } catch (Throwable $e) {
            error_log('FamilyCoins dashboard bonos: ' . $e->getMessage());
        }
    }

    api_responder(200, [
        'success' => true,
        'data' => $data,
    ]);
} catch (PDOException $e) {
    error_log('FamilyCoins dashboard: ' . $e->getMessage());
    api_error(500, 'No se ha podido cargar el panel.');
}
