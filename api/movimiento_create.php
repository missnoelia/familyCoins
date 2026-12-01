<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/bootstrap.php';

api_metodo(['POST']);

$datos = api_datos();
$nombre = api_texto($datos['nombre'] ?? $datos['titulo'] ?? '', 100);
$fecha = api_fecha(api_texto($datos['fecha'] ?? '', 10));
$coste = api_entero_positivo($datos['coste'] ?? $datos['importe'] ?? $datos['amount'] ?? null);
$tipo = strtolower(api_texto($datos['tipo'] ?? $datos['type'] ?? '', 20));

if ($nombre === '') {
    api_error(400, 'El nombre del movimiento es obligatorio.');
}

if ($fecha === null) {
    api_error(400, 'La fecha del movimiento no es válida.');
}

if ($coste === null) {
    api_error(400, 'El importe debe ser un número entero mayor que cero.');
}

$tipos = [
    'income' => 'suma',
    'ingreso' => 'suma',
    'suma' => 'suma',
    'expense' => 'resta',
    'gasto' => 'resta',
    'resta' => 'resta',
];

if (!isset($tipos[$tipo])) {
    api_error(400, 'El tipo debe ser "income"/"ingreso" o "expense"/"gasto".');
}

$efecto = $tipos[$tipo];

try {
    $usuario = api_exigir_pareja();
    $db = api_db();
    $usuarioId = (int) $usuario['id'];
    $coupleModel = new Couple($db);
    $pareja = $coupleModel->getParejaDeUsuario($usuarioId);

    if ($pareja === null) {
        api_error(404, 'No se ha encontrado la pareja.');
    }

    $destino = null;

    if (isset($datos['usuario_id']) && $datos['usuario_id'] !== '') {
        $destino = api_entero_positivo($datos['usuario_id']);

        if ($destino === null) {
            api_error(400, 'El usuario del movimiento no es válido.');
        }
    } else {
        $persona = strtolower(api_texto($datos['persona'] ?? $datos['person'] ?? 'me', 20));
        $otroId = $pareja['usuario_1_id'] === $usuarioId
            ? $pareja['usuario_2_id']
            : $pareja['usuario_1_id'];

        if (in_array($persona, ['me', 'yo', 'self'], true)) {
            $destino = $usuarioId;
        } elseif (in_array($persona, ['partner', 'pareja', 'otro'], true)) {
            $destino = $otroId;
        } else {
            api_error(400, 'La persona del movimiento no es válida.');
        }
    }

    if (!$coupleModel->esDeLaPareja($usuarioId, $destino)) {
        api_error(403, 'No puedes registrar movimientos para ese usuario.');
    }

    if ($efecto === 'resta') {
        $saldo = (new Balance($db))->getSaldoUsuario($destino);

        if ($saldo < $coste) {
            api_error(409, 'No hay coins suficientes para registrar este gasto.');
        }

        $titular = $destino;
    } else {
        // Un evento de suma acredita a la pareja del titular. El titular es el
        // otro miembro para que el importe llegue a la persona elegida.
        $titular = $pareja['usuario_1_id'] === $destino
            ? $pareja['usuario_2_id']
            : $pareja['usuario_1_id'];
    }

    $predefinidoId = null;

    if (isset($datos['predefinido_id']) && $datos['predefinido_id'] !== '' && $datos['predefinido_id'] !== null) {
        $predefinidoId = api_entero_positivo($datos['predefinido_id']);

        if ($predefinidoId === null) {
            api_error(400, 'El predefinido indicado no es válido.');
        }

        if ((new Predefined($db))->getById($predefinidoId, $usuarioId) === null) {
            api_error(404, 'El predefinido no existe o no te pertenece.');
        }
    }

    $eventoId = (new Event($db))->create(
        $titular,
        $usuarioId,
        $predefinidoId,
        $nombre,
        $fecha,
        $coste,
        $efecto,
        'manual'
    );

    $saldoDestino = (new Balance($db))->getSaldoUsuario($destino);

    api_responder(201, [
        'success' => true,
        'message' => 'Movimiento registrado correctamente.',
        'data' => [
            'id' => $eventoId,
            'usuario_id' => $destino,
            'beneficiario_id' => $destino,
            'titular_id' => $titular,
            'registrado_por_id' => $usuarioId,
            'predefinido_id' => $predefinidoId,
            'nombre' => $nombre,
            'fecha' => $fecha,
            'coste' => $coste,
            'efecto' => $efecto,
            'tipo' => $efecto === 'suma' ? 'income' : 'expense',
            'origen' => 'manual',
            'anulado' => false,
            'saldo_destino' => $saldoDestino,
        ],
    ]);
} catch (PDOException $e) {
    error_log('FamilyCoins movimiento_create: ' . $e->getMessage());
    api_error(500, 'No se ha podido registrar el movimiento.');
}
