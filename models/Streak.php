<?php
declare(strict_types=1);

/**
 * Racha de una pareja y racha individual de cada miembro.
 *
 * Cada persona registra su cuidado diario. La racha individual cuenta los días
 * consecutivos en los que esa persona ha cuidado su planta. La racha compartida
 * solo avanza cuando los dos han cuidado el mismo día y alimenta el logro
 * "En equipo".
 */
class Streak
{
    private const ZONA_POR_DEFECTO = 'Europe/Madrid';

    private PDO $db;
    private DateTimeZone $zona;

    public function __construct(PDO $db)
    {
        $this->db = $db;
        $nombreZona = getenv('STREAK_TIMEZONE');

        if ($nombreZona === false || trim($nombreZona) === '') {
            $nombreZona = self::ZONA_POR_DEFECTO;
        }

        try {
            $this->zona = new DateTimeZone($nombreZona);
        } catch (Throwable $e) {
            $this->zona = new DateTimeZone(self::ZONA_POR_DEFECTO);
        }
    }

    /**
     * Devuelve la pareja del usuario.
     *
     * @return array{id: int, usuario_1_id: int, usuario_2_id: int}
     */
    public function getPareja(int $usuarioId): array
    {
        $sql = 'SELECT id, usuario_1_id, usuario_2_id
                FROM parejas
                WHERE usuario_1_id = :usuario1 OR usuario_2_id = :usuario2
                LIMIT 1';

        $stmt = $this->db->prepare($sql);
        $stmt->bindValue(':usuario1', $usuarioId, PDO::PARAM_INT);
        $stmt->bindValue(':usuario2', $usuarioId, PDO::PARAM_INT);
        $stmt->execute();

        $pareja = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($pareja === false) {
            throw new ApiException('Debes vincular tu pareja antes de consultar la racha.', 403);
        }

        return [
            'id' => (int) $pareja['id'],
            'usuario_1_id' => (int) $pareja['usuario_1_id'],
            'usuario_2_id' => (int) $pareja['usuario_2_id'],
        ];
    }

    /**
     * Estado actual de la racha compartida y de las rachas individuales.
     *
     * @return array<string, mixed>
     */
    public function getEstado(int $usuarioId): array
    {
        $pareja = $this->getPareja($usuarioId);
        $parejaId = $pareja['id'];
        $hoy = $this->hoy();
        $ayer = $this->ayer();

        // Aplica una posible rotura o reinicio de las plantas al consultar.
        (new Plant($this->db))->sincronizar($parejaId);

        $fila = $this->getFilaStreak($parejaId);
        $entradas = $this->getEntradas($parejaId, $hoy);
        $miembros = $this->getMiembros($pareja, $hoy, $ayer);

        $completado = in_array($pareja['usuario_1_id'], $entradas, true)
            && in_array($pareja['usuario_2_id'], $entradas, true);

        $ultimo = $fila['ultimo_dia_completo'];
        $racha = (int) $fila['racha_actual'];

        // Si el último día completo no es hoy ni ayer, la racha ya está rota.
        if ($ultimo === null || ($ultimo !== $hoy && $ultimo !== $ayer)) {
            $racha = 0;
        }

        $miembro = $this->buscarMiembro($miembros, $usuarioId);
        $otroMiembro = $pareja['usuario_1_id'] === $usuarioId
            ? $pareja['usuario_2_id']
            : $pareja['usuario_1_id'];

        return [
            'pareja_id' => $parejaId,
            'racha_actual' => $racha,
            'racha_maxima' => (int) $fila['racha_maxima'],
            'ultimo_dia_completo' => $ultimo,
            'fecha' => $hoy,
            'completado_hoy' => $completado,
            'yo_he_entrado' => in_array($usuarioId, $entradas, true),
            'pareja_ha_entrado' => in_array($otroMiembro, $entradas, true),
            'miembros' => $miembros,
            'mi_racha_actual' => $miembro['racha_actual'] ?? 0,
            'mi_racha_maxima' => $miembro['racha_maxima'] ?? 0,
            'mi_ultimo_cuidado' => $miembro['ultimo_cuidado'] ?? null,
            'cuido_hoy' => $miembro['cuido_hoy'] ?? false,
        ];
    }

    /**
     * Estado de cuidado de cada miembro, sin la racha compartida.
     *
     * @return array<string, mixed>
     */
    public function getCuidados(int $usuarioId): array
    {
        $pareja = $this->getPareja($usuarioId);
        $hoy = $this->hoy();
        $ayer = $this->ayer();

        (new Plant($this->db))->sincronizar($pareja['id']);

        $miembros = $this->getMiembros($pareja, $hoy, $ayer);
        $miembro = $this->buscarMiembro($miembros, $usuarioId);

        return [
            'pareja_id' => $pareja['id'],
            'fecha' => $hoy,
            'miembros' => $miembros,
            'mi_racha_actual' => $miembro['racha_actual'] ?? 0,
            'mi_racha_maxima' => $miembro['racha_maxima'] ?? 0,
            'mi_ultimo_cuidado' => $miembro['ultimo_cuidado'] ?? null,
            'cuido_hoy' => $miembro['cuido_hoy'] ?? false,
        ];
    }

    /**
     * Registra el cuidado de hoy del usuario y avanza su racha individual.
     *
     * Es idempotente: repetir el cuidado el mismo día no duplica nada. La fila
     * de la pareja se bloquea para que dos peticiones simultáneas no sumen dos
     * veces el mismo día.
     *
     * @return array<string, mixed>
     */
    public function registrarEntrada(int $usuarioId): array
    {
        $pareja = $this->getPareja($usuarioId);
        $parejaId = $pareja['id'];
        $hoy = $this->hoy();
        $ayer = $this->ayer();

        $registrada = false;
        $completadoAhora = false;

        $this->db->beginTransaction();

        try {
            // Serializa las entradas de la misma pareja.
            $stmt = $this->db->prepare('SELECT id FROM parejas WHERE id = :id FOR UPDATE');
            $stmt->bindValue(':id', $parejaId, PDO::PARAM_INT);
            $stmt->execute();

            if ($stmt->fetchColumn() === false) {
                throw new ApiException('La pareja ya no existe.', 409);
            }

            // La degradación se calcula con el último cuidado anterior a hoy.
            (new Plant($this->db))->sincronizar($parejaId);

            $stmt = $this->db->prepare(
                'INSERT IGNORE INTO pareja_streaks (pareja_id)
                 VALUES (:pareja_id)'
            );
            $stmt->bindValue(':pareja_id', $parejaId, PDO::PARAM_INT);
            $stmt->execute();

            $stmt = $this->db->prepare(
                'INSERT IGNORE INTO pareja_streak_checkins (pareja_id, usuario_id, fecha)
                 VALUES (:pareja_id, :usuario_id, :fecha)'
            );
            $stmt->bindValue(':pareja_id', $parejaId, PDO::PARAM_INT);
            $stmt->bindValue(':usuario_id', $usuarioId, PDO::PARAM_INT);
            $stmt->bindValue(':fecha', $hoy, PDO::PARAM_STR);
            $stmt->execute();

            $registrada = $stmt->rowCount() > 0;

            if ($registrada) {
                // Solo crece la planta de quien cuida.
                (new Plant($this->db))->registrarCuidado($parejaId, $usuarioId);
            }

            $fila = $this->getFilaStreak($parejaId);
            $entradas = $this->getEntradas($parejaId, $hoy);

            $completado = in_array($pareja['usuario_1_id'], $entradas, true)
                && in_array($pareja['usuario_2_id'], $entradas, true);

            $ultimo = $fila['ultimo_dia_completo'];

            if ($completado && $ultimo !== $hoy) {
                $racha = $ultimo === $ayer ? (int) $fila['racha_actual'] + 1 : 1;
                $maxima = max((int) $fila['racha_maxima'], $racha);

                $stmt = $this->db->prepare(
                    'UPDATE pareja_streaks
                     SET racha_actual = :racha_actual,
                         racha_maxima = :racha_maxima,
                         ultimo_dia_completo = :ultimo_dia,
                         updated_at = NOW()
                     WHERE pareja_id = :pareja_id'
                );
                $stmt->bindValue(':racha_actual', $racha, PDO::PARAM_INT);
                $stmt->bindValue(':racha_maxima', $maxima, PDO::PARAM_INT);
                $stmt->bindValue(':ultimo_dia', $hoy, PDO::PARAM_STR);
                $stmt->bindValue(':pareja_id', $parejaId, PDO::PARAM_INT);
                $stmt->execute();

                $completadoAhora = true;
            }

            $this->db->commit();
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }

            throw $e;
        }

        $estado = $this->getEstado($usuarioId);
        $estado['registrada'] = $registrada;
        $estado['completado_ahora'] = $completadoAhora;
        $estado['cuidado_ahora'] = $registrada;

        return $estado;
    }

    /**
     * @return array{racha_actual: int, racha_maxima: int, ultimo_dia_completo: ?string}
     */
    private function getFilaStreak(int $parejaId): array
    {
        $stmt = $this->db->prepare(
            'SELECT racha_actual, racha_maxima, ultimo_dia_completo
             FROM pareja_streaks
             WHERE pareja_id = :pareja_id
             LIMIT 1'
        );
        $stmt->bindValue(':pareja_id', $parejaId, PDO::PARAM_INT);
        $stmt->execute();

        $fila = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($fila === false) {
            return [
                'racha_actual' => 0,
                'racha_maxima' => 0,
                'ultimo_dia_completo' => null,
            ];
        }

        return [
            'racha_actual' => (int) $fila['racha_actual'],
            'racha_maxima' => (int) $fila['racha_maxima'],
            'ultimo_dia_completo' => $fila['ultimo_dia_completo'] === null
                ? null
                : (string) $fila['ultimo_dia_completo'],
        ];
    }

    /**
     * @return array<int, int>
     */
    private function getEntradas(int $parejaId, string $fecha): array
    {
        $stmt = $this->db->prepare(
            'SELECT usuario_id
             FROM pareja_streak_checkins
             WHERE pareja_id = :pareja_id AND fecha = :fecha'
        );
        $stmt->bindValue(':pareja_id', $parejaId, PDO::PARAM_INT);
        $stmt->bindValue(':fecha', $fecha, PDO::PARAM_STR);
        $stmt->execute();

        return array_map('intval', $stmt->fetchAll(PDO::FETCH_COLUMN));
    }

    /**
     * @param array{id: int, usuario_1_id: int, usuario_2_id: int} $pareja
     * @return array<int, array<string, mixed>>
     */
    private function getMiembros(array $pareja, string $hoy, string $ayer): array
    {
        $nombres = $this->getNombres([$pareja['usuario_1_id'], $pareja['usuario_2_id']]);
        $miembros = [];

        foreach ([$pareja['usuario_1_id'], $pareja['usuario_2_id']] as $miembroId) {
            $fechas = $this->getFechasUsuario($pareja['id'], $miembroId);
            [$actual, $maxima] = $this->calcularRachas($fechas, $hoy, $ayer);
            $ultimo = $fechas === [] ? null : $fechas[count($fechas) - 1];

            $miembros[] = [
                'usuario_id' => $miembroId,
                'nombre' => $nombres[$miembroId] ?? '',
                'racha_actual' => $actual,
                'racha_maxima' => $maxima,
                'ultimo_cuidado' => $ultimo,
                'cuido_hoy' => in_array($hoy, $fechas, true),
                'total_cuidados' => count($fechas),
            ];
        }

        return $miembros;
    }

    /**
     * Fechas de cuidado de un miembro, de la más antigua a la más reciente.
     *
     * @return array<int, string>
     */
    private function getFechasUsuario(int $parejaId, int $usuarioId): array
    {
        $stmt = $this->db->prepare(
            'SELECT DISTINCT fecha
             FROM pareja_streak_checkins
             WHERE pareja_id = :pareja_id AND usuario_id = :usuario_id
             ORDER BY fecha ASC'
        );
        $stmt->bindValue(':pareja_id', $parejaId, PDO::PARAM_INT);
        $stmt->bindValue(':usuario_id', $usuarioId, PDO::PARAM_INT);
        $stmt->execute();

        return array_map('strval', $stmt->fetchAll(PDO::FETCH_COLUMN));
    }

    /**
     * Calcula la racha actual y la máxima a partir de las fechas de cuidado.
     *
     * La racha actual sigue viva si el último cuidado fue hoy o ayer.
     *
     * @param array<int, string> $fechas
     * @return array{0: int, 1: int}
     */
    private function calcularRachas(array $fechas, string $hoy, string $ayer): array
    {
        if ($fechas === []) {
            return [0, 0];
        }

        $maxima = 1;
        $actual = 1;

        for ($i = 1; $i < count($fechas); $i++) {
            if ($this->diferenciaDias($fechas[$i - 1], $fechas[$i]) === 1) {
                $actual++;
            } else {
                $actual = 1;
            }

            $maxima = max($maxima, $actual);
        }

        $ultimo = $fechas[count($fechas) - 1];

        if ($ultimo !== $hoy && $ultimo !== $ayer) {
            $actual = 0;
        }

        return [$actual, $maxima];
    }

    /**
     * @param array<int, array<string, mixed>> $miembros
     * @return array<string, mixed>|null
     */
    private function buscarMiembro(array $miembros, int $usuarioId): ?array
    {
        foreach ($miembros as $miembro) {
            if ((int) $miembro['usuario_id'] === $usuarioId) {
                return $miembro;
            }
        }

        return null;
    }

    /**
     * @param array<int, int> $usuarios
     * @return array<int, string>
     */
    private function getNombres(array $usuarios): array
    {
        $stmt = $this->db->prepare(
            'SELECT id, nombre FROM usuarios WHERE id IN (:usuario1, :usuario2)'
        );
        $stmt->bindValue(':usuario1', $usuarios[0], PDO::PARAM_INT);
        $stmt->bindValue(':usuario2', $usuarios[1], PDO::PARAM_INT);
        $stmt->execute();

        $nombres = [];

        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $fila) {
            $nombres[(int) $fila['id']] = (string) $fila['nombre'];
        }

        return $nombres;
    }

    private function diferenciaDias(string $desde, string $hasta): int
    {
        $inicio = DateTimeImmutable::createFromFormat('!Y-m-d', $desde);
        $fin = DateTimeImmutable::createFromFormat('!Y-m-d', $hasta);

        if ($inicio === false || $fin === false) {
            return 0;
        }

        return (int) $inicio->diff($fin)->format('%a');
    }

    private function hoy(): string
    {
        return (new DateTimeImmutable('now', $this->zona))->format('Y-m-d');
    }

    private function ayer(): string
    {
        return (new DateTimeImmutable('now', $this->zona))
            ->modify('-1 day')
            ->format('Y-m-d');
    }
}
