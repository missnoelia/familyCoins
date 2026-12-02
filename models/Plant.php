<?php
declare(strict_types=1);

/**
 * Plantas de una pareja: una por cada miembro.
 *
 * Cada persona cuida su propia planta. La planta crece un día por cada cuidado
 * individual y se degrada o reinicia cuando su dueño deja de cuidarla. Las
 * plantas de pago deben comprarse antes en la tienda del jardín; cambiar de
 * planta no cuesta coins.
 */
class Plant
{
    public const DIAS_REINICIO = 4;

    /** Días necesarios para pasar de cada etapa a la siguiente. */
    public const UMBRALES = [3, 4, 7, 16];

    /**
     * Catálogo de respaldo. La fuente principal es la tabla jardin_items, pero
     * este array permite que el modelo funcione aunque el catálogo esté vacío.
     */
    public const CATALOGO = [
        'tulip' => [
            'nombre' => 'Tulipán',
            'descripcion' => 'Alegre y delicado',
            'emoji' => '🌷',
            'precio' => 0,
        ],
        'sunflower' => [
            'nombre' => 'Girasol',
            'descripcion' => 'Siempre busca la luz',
            'emoji' => '🌻',
            'precio' => 35,
        ],
        'monstera' => [
            'nombre' => 'Monstera',
            'descripcion' => 'Verde y resistente',
            'emoji' => '🪴',
            'precio' => 0,
        ],
        'cactus' => [
            'nombre' => 'Cactus',
            'descripcion' => 'Pequeño pero fuerte',
            'emoji' => '🌵',
            'precio' => 25,
        ],
        'rose' => [
            'nombre' => 'Rosal',
            'descripcion' => 'Un clásico del jardín',
            'emoji' => '🌹',
            'precio' => 45,
        ],
        'cherry' => [
            'nombre' => 'Cerezo',
            'descripcion' => 'Florece en primavera',
            'emoji' => '🌸',
            'precio' => 60,
        ],
        'seedling' => [
            'nombre' => 'Brote',
            'descripcion' => 'Todo empieza aquí',
            'emoji' => '🌱',
            'precio' => 0,
        ],
        'helecho' => [
            'nombre' => 'Helecho',
            'descripcion' => 'Verde y tranquilo, prospera con cuidados',
            'emoji' => '🌿',
            'precio' => 30,
        ],
        'suculenta' => [
            'nombre' => 'Suculenta',
            'descripcion' => 'Pequeña pero llena de vida',
            'emoji' => '🪷',
            'precio' => 20,
        ],
    ];

    public const ETAPAS = [
        0 => ['id' => 'semilla', 'nombre' => 'Semilla'],
        1 => ['id' => 'brote', 'nombre' => 'Brote'],
        2 => ['id' => 'joven', 'nombre' => 'Joven'],
        3 => ['id' => 'fuerte', 'nombre' => 'Fuerte'],
        4 => ['id' => 'floracion', 'nombre' => 'Floración'],
    ];

    private PDO $db;

    /** @var array<string, array<string, mixed>> */
    private array $catalogoPlantas = [];

    public function __construct(PDO $db)
    {
        $this->db = $db;
    }

    /**
     * Catálogo de plantas disponibles.
     *
     * @return array<int, array<string, mixed>>
     */
    public function getCatalogo(): array
    {
        return array_values($this->catalogoPlantas());
    }

    /**
     * @return array<int, array{id: string, nombre: string}>
     */
    public static function getEtapas(): array
    {
        return array_values(self::ETAPAS);
    }

    /**
     * Estado de las dos plantas de la pareja del usuario.
     *
     * `planta` se mantiene como alias de la planta del usuario autenticado para
     * no romper a los clientes anteriores. `mi_planta` y `plantas` son los
     * campos nuevos con la información de ambos miembros.
     *
     * @return array<string, mixed>
     */
    public function getEstado(int $usuarioId): array
    {
        $pareja = $this->getPareja($usuarioId);
        $this->sincronizar($pareja['id']);

        $miembros = [$pareja['usuario_1_id'], $pareja['usuario_2_id']];
        $filas = $this->getFilas($pareja['id']);
        $nombres = $this->getNombres($miembros);
        $catalogo = $this->catalogoPlantas();

        $plantas = [];
        $miPlanta = null;

        foreach ($miembros as $miembroId) {
            $fila = $filas[$miembroId] ?? null;
            $planta = $fila === null ? null : $this->formatear($fila, $catalogo);
            $esMia = $miembroId === $usuarioId;

            if ($esMia) {
                $miPlanta = $planta;
            }

            $plantas[] = [
                'usuario_id' => $miembroId,
                'nombre_usuario' => $nombres[$miembroId] ?? '',
                'es_mia' => $esMia,
                'planta' => $planta,
            ];
        }

        return [
            'pareja_id' => $pareja['id'],
            'fecha' => api_hoy()->format('Y-m-d'),
            'catalogo' => array_values($catalogo),
            'etapas' => self::getEtapas(),
            'umbrales' => self::UMBRALES,
            'coste_cambio' => 0,
            'planta' => $miPlanta,
            'mi_planta' => $miPlanta,
            'plantas' => $plantas,
        ];
    }

    /**
     * Elige o cambia la planta del usuario.
     *
     * Cambiar de planta es gratis, pero las plantas de pago deben estar en el
     * inventario compartido de la pareja. El cambio conserva la etapa y el
     * progreso de esa persona.
     *
     * @return array{estado: array<string, mixed>, coste: int}
     */
    public function elegir(int $usuarioId, string $plantaId): array
    {
        $plantaId = strtolower(trim($plantaId));
        $catalogo = $this->catalogoPlantas();

        if (!isset($catalogo[$plantaId])) {
            throw new ApiException('La planta indicada no existe.', 400);
        }

        $pareja = $this->getPareja($usuarioId);
        $parejaId = $pareja['id'];
        $planta = $catalogo[$plantaId];

        if ((int) $planta['precio'] > 0
            && !(new Garden($this->db))->tiene($parejaId, $plantaId)
        ) {
            throw new ApiException(
                'Primero debes comprar esta planta en la tienda del jardín.',
                409
            );
        }

        $this->db->beginTransaction();

        try {
            $stmt = $this->db->prepare('SELECT id FROM parejas WHERE id = :id FOR UPDATE');
            $stmt->bindValue(':id', $parejaId, PDO::PARAM_INT);
            $stmt->execute();

            if ($stmt->fetchColumn() === false) {
                throw new ApiException('La pareja ya no existe.', 409);
            }

            $fila = $this->getFila($parejaId, $usuarioId, true);

            if ($fila === null) {
                $stmt = $this->db->prepare(
                    'INSERT INTO pareja_plantas
                        (pareja_id, usuario_id, planta_id, etapa, etapa_maxima,
                         progreso_dias, elegida_por_id, elegida_en, updated_at)
                     VALUES
                        (:pareja_id, :usuario_id, :planta_id, 0, 0, 0,
                         :elegida_por_id, NOW(), NOW())'
                );
                $stmt->bindValue(':pareja_id', $parejaId, PDO::PARAM_INT);
                $stmt->bindValue(':usuario_id', $usuarioId, PDO::PARAM_INT);
                $stmt->bindValue(':planta_id', $plantaId, PDO::PARAM_STR);
                $stmt->bindValue(':elegida_por_id', $usuarioId, PDO::PARAM_INT);
                $stmt->execute();
            } elseif ($fila['planta_id'] !== $plantaId) {
                $stmt = $this->db->prepare(
                    'UPDATE pareja_plantas
                     SET planta_id = :planta_id,
                         elegida_por_id = :usuario_id,
                         elegida_en = NOW(),
                         updated_at = NOW()
                     WHERE pareja_id = :pareja_id AND usuario_id = :usuario_actual'
                );
                $stmt->bindValue(':planta_id', $plantaId, PDO::PARAM_STR);
                $stmt->bindValue(':usuario_id', $usuarioId, PDO::PARAM_INT);
                $stmt->bindValue(':pareja_id', $parejaId, PDO::PARAM_INT);
                $stmt->bindValue(':usuario_actual', $usuarioId, PDO::PARAM_INT);
                $stmt->execute();
            }

            $this->db->commit();
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }

            throw $e;
        }

        return [
            'estado' => $this->getEstado($usuarioId),
            'coste' => 0,
        ];
    }

    /**
     * Aplica rotura o reinicio a cada planta según los días transcurridos desde
     * el último cuidado de su dueño.
     *
     * Es idempotente para el mismo último día y para cada planta.
     */
    public function sincronizar(int $parejaId): void
    {
        $propia = !$this->db->inTransaction();

        if ($propia) {
            $this->db->beginTransaction();
        }

        try {
            $stmt = $this->db->prepare(
                'SELECT pareja_id, usuario_id, planta_id, etapa, etapa_maxima,
                        progreso_dias, degradada_para, reiniciada_para,
                        elegida_por_id, elegida_en, updated_at
                 FROM pareja_plantas
                 WHERE pareja_id = :pareja_id'
            );
            $stmt->bindValue(':pareja_id', $parejaId, PDO::PARAM_INT);
            $stmt->execute();

            $filas = $stmt->fetchAll(PDO::FETCH_ASSOC);

            if ($filas === []) {
                if ($propia) {
                    $this->db->commit();
                }

                return;
            }

            $ultimos = $this->getUltimosCuidados($parejaId);
            $hoy = api_hoy()->format('Y-m-d');

            foreach ($filas as $fila) {
                $usuarioId = (int) $fila['usuario_id'];
                $ultimo = $ultimos[$usuarioId] ?? null;

                if ($ultimo === null) {
                    continue;
                }

                $dias = $this->diferenciaDias($ultimo, $hoy);

                if ($dias >= self::DIAS_REINICIO) {
                    $stmt = $this->db->prepare(
                        'UPDATE pareja_plantas
                         SET etapa = 0,
                             progreso_dias = 0,
                             reiniciada_para = :ultimo,
                             updated_at = NOW()
                         WHERE pareja_id = :pareja_id
                           AND usuario_id = :usuario_id
                           AND (reiniciada_para IS NULL OR reiniciada_para <> :ultimo_control)'
                    );
                    $stmt->bindValue(':ultimo', $ultimo, PDO::PARAM_STR);
                    $stmt->bindValue(':ultimo_control', $ultimo, PDO::PARAM_STR);
                    $stmt->bindValue(':pareja_id', $parejaId, PDO::PARAM_INT);
                    $stmt->bindValue(':usuario_id', $usuarioId, PDO::PARAM_INT);
                    $stmt->execute();
                } elseif ($dias >= 2) {
                    $stmt = $this->db->prepare(
                        'UPDATE pareja_plantas
                         SET etapa = GREATEST(0, etapa - 1),
                             progreso_dias = 0,
                             degradada_para = :ultimo,
                             updated_at = NOW()
                         WHERE pareja_id = :pareja_id
                           AND usuario_id = :usuario_id
                           AND (degradada_para IS NULL OR degradada_para <> :degradada_control)
                           AND (reiniciada_para IS NULL OR reiniciada_para <> :reiniciada_control)'
                    );
                    $stmt->bindValue(':ultimo', $ultimo, PDO::PARAM_STR);
                    $stmt->bindValue(':degradada_control', $ultimo, PDO::PARAM_STR);
                    $stmt->bindValue(':reiniciada_control', $ultimo, PDO::PARAM_STR);
                    $stmt->bindValue(':pareja_id', $parejaId, PDO::PARAM_INT);
                    $stmt->bindValue(':usuario_id', $usuarioId, PDO::PARAM_INT);
                    $stmt->execute();
                }
            }

            if ($propia) {
                $this->db->commit();
            }
        } catch (Throwable $e) {
            if ($propia && $this->db->inTransaction()) {
                $this->db->rollBack();
            }

            throw $e;
        }
    }

    /**
     * Suma un día de crecimiento a la planta de un usuario concreto.
     *
     * Debe llamarse dentro de la transacción de Streak::registrarEntrada().
     */
    public function registrarCuidado(int $parejaId, int $usuarioId): void
    {
        $propia = !$this->db->inTransaction();

        if ($propia) {
            $this->db->beginTransaction();
        }

        try {
            $stmt = $this->db->prepare(
                'SELECT pareja_id, usuario_id, planta_id, etapa, etapa_maxima,
                        progreso_dias, degradada_para, reiniciada_para,
                        elegida_por_id, elegida_en, updated_at
                 FROM pareja_plantas
                 WHERE pareja_id = :pareja_id AND usuario_id = :usuario_id
                 LIMIT 1
                 FOR UPDATE'
            );
            $stmt->bindValue(':pareja_id', $parejaId, PDO::PARAM_INT);
            $stmt->bindValue(':usuario_id', $usuarioId, PDO::PARAM_INT);
            $stmt->execute();

            $fila = $stmt->fetch(PDO::FETCH_ASSOC);

            if ($fila === false) {
                if ($propia) {
                    $this->db->commit();
                }

                return;
            }

            $etapa = (int) $fila['etapa'];
            $progreso = (int) $fila['progreso_dias'] + 1;
            $maxima = (int) $fila['etapa_maxima'];

            while ($etapa < 4 && $progreso >= self::UMBRALES[$etapa]) {
                $progreso -= self::UMBRALES[$etapa];
                $etapa++;
            }

            if ($etapa >= 4) {
                $etapa = 4;
                $progreso = 0;
            }

            $maxima = max($maxima, $etapa);

            $stmt = $this->db->prepare(
                'UPDATE pareja_plantas
                 SET etapa = :etapa,
                     etapa_maxima = :etapa_maxima,
                     progreso_dias = :progreso,
                     degradada_para = NULL,
                     reiniciada_para = NULL,
                     updated_at = NOW()
                 WHERE pareja_id = :pareja_id AND usuario_id = :usuario_id'
            );
            $stmt->bindValue(':etapa', $etapa, PDO::PARAM_INT);
            $stmt->bindValue(':etapa_maxima', $maxima, PDO::PARAM_INT);
            $stmt->bindValue(':progreso', $progreso, PDO::PARAM_INT);
            $stmt->bindValue(':pareja_id', $parejaId, PDO::PARAM_INT);
            $stmt->bindValue(':usuario_id', $usuarioId, PDO::PARAM_INT);
            $stmt->execute();

            if ($propia) {
                $this->db->commit();
            }
        } catch (Throwable $e) {
            if ($propia && $this->db->inTransaction()) {
                $this->db->rollBack();
            }

            throw $e;
        }
    }

    /**
     * @return array{id: int, usuario_1_id: int, usuario_2_id: int}
     */
    private function getPareja(int $usuarioId): array
    {
        $pareja = (new Couple($this->db))->getParejaDeUsuario($usuarioId);

        if ($pareja === null) {
            throw new ApiException('Debes vincular tu pareja antes de cuidar la planta.', 403);
        }

        return [
            'id' => $pareja['id'],
            'usuario_1_id' => $pareja['usuario_1_id'],
            'usuario_2_id' => $pareja['usuario_2_id'],
        ];
    }

    /**
     * Plantas de la pareja indexadas por usuario_id.
     *
     * @return array<int, array<string, mixed>>
     */
    private function getFilas(int $parejaId): array
    {
        $stmt = $this->db->prepare(
            'SELECT pareja_id, usuario_id, planta_id, etapa, etapa_maxima,
                    progreso_dias, degradada_para, reiniciada_para,
                    elegida_por_id, elegida_en, updated_at
             FROM pareja_plantas
             WHERE pareja_id = :pareja_id'
        );
        $stmt->bindValue(':pareja_id', $parejaId, PDO::PARAM_INT);
        $stmt->execute();

        $filas = [];

        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $fila) {
            $normalizada = $this->normalizarFila($fila);
            $filas[$normalizada['usuario_id']] = $normalizada;
        }

        return $filas;
    }

    /**
     * @return array<string, mixed>|null
     */
    private function getFila(int $parejaId, int $usuarioId, bool $bloquear = false): ?array
    {
        $sql = 'SELECT pareja_id, usuario_id, planta_id, etapa, etapa_maxima,
                       progreso_dias, degradada_para, reiniciada_para,
                       elegida_por_id, elegida_en, updated_at
                FROM pareja_plantas
                WHERE pareja_id = :pareja_id AND usuario_id = :usuario_id
                LIMIT 1';

        if ($bloquear) {
            $sql .= ' FOR UPDATE';
        }

        $stmt = $this->db->prepare($sql);
        $stmt->bindValue(':pareja_id', $parejaId, PDO::PARAM_INT);
        $stmt->bindValue(':usuario_id', $usuarioId, PDO::PARAM_INT);
        $stmt->execute();

        $fila = $stmt->fetch(PDO::FETCH_ASSOC);

        return $fila === false ? null : $this->normalizarFila($fila);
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

    /**
     * Último día de cuidado de cada miembro de la pareja.
     *
     * @return array<int, string>
     */
    private function getUltimosCuidados(int $parejaId): array
    {
        $stmt = $this->db->prepare(
            'SELECT usuario_id, MAX(fecha) AS ultimo
             FROM pareja_streak_checkins
             WHERE pareja_id = :pareja_id
             GROUP BY usuario_id'
        );
        $stmt->bindValue(':pareja_id', $parejaId, PDO::PARAM_INT);
        $stmt->execute();

        $ultimos = [];

        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $fila) {
            $ultimos[(int) $fila['usuario_id']] = (string) $fila['ultimo'];
        }

        return $ultimos;
    }

    /**
     * Catálogo de plantas indexado por clave.
     *
     * @return array<string, array<string, mixed>>
     */
    private function catalogoPlantas(): array
    {
        if ($this->catalogoPlantas !== []) {
            return $this->catalogoPlantas;
        }

        $plantas = (new Garden($this->db))->getPlantas();

        if ($plantas === []) {
            foreach (self::CATALOGO as $clave => $planta) {
                $plantas[] = [
                    'clave' => $clave,
                    'tipo' => Garden::TIPO_PLANTA,
                    'nombre' => $planta['nombre'],
                    'descripcion' => $planta['descripcion'],
                    'emoji' => $planta['emoji'],
                    'precio' => $planta['precio'],
                    'activo' => true,
                ];
            }
        }

        foreach ($plantas as $planta) {
            $this->catalogoPlantas[(string) $planta['clave']] = $planta;
        }

        return $this->catalogoPlantas;
    }

    /**
     * @param array<string, mixed> $fila
     * @return array<string, mixed>
     */
    private function normalizarFila(array $fila): array
    {
        return [
            'pareja_id' => (int) $fila['pareja_id'],
            'usuario_id' => (int) $fila['usuario_id'],
            'planta_id' => (string) $fila['planta_id'],
            'etapa' => (int) $fila['etapa'],
            'etapa_maxima' => (int) $fila['etapa_maxima'],
            'progreso_dias' => (int) $fila['progreso_dias'],
            'degradada_para' => $fila['degradada_para'],
            'reiniciada_para' => $fila['reiniciada_para'],
            'elegida_por_id' => (int) $fila['elegida_por_id'],
            'elegida_en' => $fila['elegida_en'],
            'updated_at' => $fila['updated_at'],
        ];
    }

    /**
     * @param array<string, mixed> $fila
     * @param array<string, array<string, mixed>> $catalogo
     * @return array<string, mixed>
     */
    private function formatear(array $fila, array $catalogo): array
    {
        $etapa = (int) $fila['etapa'];
        $etapa = max(0, min(4, $etapa));
        $umbral = $etapa < 4 ? self::UMBRALES[$etapa] : null;
        $progreso = (int) $fila['progreso_dias'];
        $planta = $catalogo[$fila['planta_id']] ?? [
            'clave' => $fila['planta_id'],
            'nombre' => $fila['planta_id'],
            'descripcion' => null,
            'emoji' => '🌱',
            'precio' => 0,
        ];

        return [
            'planta_id' => $fila['planta_id'],
            'clave' => $planta['clave'] ?? $fila['planta_id'],
            'nombre' => $planta['nombre'],
            'descripcion' => $planta['descripcion'],
            'emoji' => $planta['emoji'] ?? '🌱',
            'precio' => (int) ($planta['precio'] ?? 0),
            'etapa' => $etapa,
            'etapa_id' => self::ETAPAS[$etapa]['id'],
            'etapa_nombre' => self::ETAPAS[$etapa]['nombre'],
            'etapa_maxima' => (int) $fila['etapa_maxima'],
            'etapa_maxima_id' => self::ETAPAS[(int) $fila['etapa_maxima']]['id'],
            'progreso_dias' => $progreso,
            'dias_para_siguiente' => $umbral === null ? null : max(0, $umbral - $progreso),
            'progreso_etapa' => $umbral === null ? 100 : (int) floor(min(100, ($progreso / $umbral) * 100)),
            'completada' => $etapa >= 4,
            'elegida_por_id' => (int) $fila['elegida_por_id'],
            'elegida_en' => $fila['elegida_en'],
            'updated_at' => $fila['updated_at'],
        ];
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
}
