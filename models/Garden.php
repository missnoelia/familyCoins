<?php
declare(strict_types=1);

/**
 * Tienda del jardín e inventario compartido de la pareja.
 *
 * El catálogo vive en la tabla jardin_items y contiene tanto plantas como
 * adornos. Las plantas gratuitas están disponibles sin compra; las de pago y
 * los adornos se compran una sola vez por pareja. Solo paga quien compra.
 */
class Garden
{
    public const TIPO_PLANTA = 'planta';

    public const TIPO_DECORACION = 'decoracion';

    public const TIPOS = [self::TIPO_PLANTA, self::TIPO_DECORACION];

    private PDO $db;

    public function __construct(PDO $db)
    {
        $this->db = $db;
    }

    /**
     * Catálogo completo de artículos activos.
     *
     * @return array<int, array<string, mixed>>
     */
    public function getCatalogo(): array
    {
        $stmt = $this->db->query(
            'SELECT clave, tipo, nombre, descripcion, emoji, precio, activo
             FROM jardin_items
             WHERE activo = TRUE
             ORDER BY tipo ASC, precio ASC, nombre ASC'
        );

        return array_map(
            static fn (array $item): array => self::normalizarItem($item),
            $stmt->fetchAll(PDO::FETCH_ASSOC)
        );
    }

    /**
     * Catálogo de plantas, indexado por clave.
     *
     * @return array<int, array<string, mixed>>
     */
    public function getPlantas(): array
    {
        return array_values(array_filter(
            $this->getCatalogo(),
            static fn (array $item): bool => $item['tipo'] === self::TIPO_PLANTA
        ));
    }

    /**
     * Devuelve un artículo del catálogo por su clave.
     *
     * @return array<string, mixed>|null
     */
    public function getItem(string $clave): ?array
    {
        $stmt = $this->db->prepare(
            'SELECT clave, tipo, nombre, descripcion, emoji, precio, activo
             FROM jardin_items
             WHERE clave = :clave AND activo = TRUE
             LIMIT 1'
        );
        $stmt->bindValue(':clave', strtolower(trim($clave)), PDO::PARAM_STR);
        $stmt->execute();

        $item = $stmt->fetch(PDO::FETCH_ASSOC);

        return $item === false ? null : self::normalizarItem($item);
    }

    /**
     * Inventario de la pareja con los datos del catálogo.
     *
     * @return array<int, array<string, mixed>>
     */
    public function getInventario(int $parejaId): array
    {
        $stmt = $this->db->prepare(
            'SELECT i.id, i.pareja_id, i.item_clave, i.comprado_por_id, i.evento_id,
                    i.created_at, j.tipo, j.nombre, j.descripcion, j.emoji, j.precio,
                    u.nombre AS comprado_por_nombre
             FROM pareja_inventario i
             INNER JOIN jardin_items j ON j.clave = i.item_clave
             INNER JOIN usuarios u ON u.id = i.comprado_por_id
             WHERE i.pareja_id = :pareja_id
             ORDER BY i.created_at DESC, i.id DESC'
        );
        $stmt->bindValue(':pareja_id', $parejaId, PDO::PARAM_INT);
        $stmt->execute();

        return array_map(
            static fn (array $item): array => self::normalizarInventario($item),
            $stmt->fetchAll(PDO::FETCH_ASSOC)
        );
    }

    /**
     * Estado completo de la tienda del jardín para el usuario.
     *
     * @return array<string, mixed>
     */
    public function getEstado(int $usuarioId): array
    {
        $pareja = $this->getPareja($usuarioId);
        $inventario = $this->getInventario($pareja['id']);
        $comprados = array_map(
            static fn (array $item): string => (string) $item['item_clave'],
            $inventario
        );

        $catalogo = array_map(
            static function (array $item) use ($comprados): array {
                $item['comprado'] = in_array($item['clave'], $comprados, true);
                $item['comprable'] = (int) $item['precio'] > 0;

                return $item;
            },
            $this->getCatalogo()
        );

        return [
            'pareja_id' => $pareja['id'],
            'catalogo' => $catalogo,
            'inventario' => $inventario,
            'comprados' => $comprados,
            'saldo' => (new Balance($this->db))->getSaldoUsuario($usuarioId),
        ];
    }

    /**
     * Compra un artículo del jardín. Solo paga el usuario que compra.
     *
     * @return array<string, mixed>
     */
    public function comprar(int $usuarioId, string $clave): array
    {
        $clave = strtolower(trim($clave));
        $pareja = $this->getPareja($usuarioId);
        $item = $this->getItem($clave);

        if ($item === null) {
            throw new ApiException('El artículo no existe o no está disponible.', 404);
        }

        $precio = (int) $item['precio'];

        if ($precio <= 0) {
            throw new ApiException('Este artículo no necesita compra.', 400);
        }

        $eventoId = null;

        $this->db->beginTransaction();

        try {
            $stmt = $this->db->prepare('SELECT id FROM parejas WHERE id = :id FOR UPDATE');
            $stmt->bindValue(':id', $pareja['id'], PDO::PARAM_INT);
            $stmt->execute();

            if ($stmt->fetchColumn() === false) {
                throw new ApiException('La pareja ya no existe.', 409);
            }

            $stmt = $this->db->prepare(
                'SELECT id FROM pareja_inventario
                 WHERE pareja_id = :pareja_id AND item_clave = :clave
                 LIMIT 1'
            );
            $stmt->bindValue(':pareja_id', $pareja['id'], PDO::PARAM_INT);
            $stmt->bindValue(':clave', $clave, PDO::PARAM_STR);
            $stmt->execute();

            if ($stmt->fetchColumn() !== false) {
                throw new ApiException('Ya tenéis este artículo en el jardín.', 409);
            }

            $saldo = (new Balance($this->db))->getSaldoUsuario($usuarioId);

            if ($saldo < $precio) {
                throw new ApiException(
                    'No tienes coins suficientes para comprar ' . $item['nombre'] . '.',
                    409
                );
            }

            $eventoId = (new Event($this->db))->create(
                $usuarioId,
                $usuarioId,
                null,
                (string) $item['nombre'],
                api_hoy()->format('Y-m-d'),
                $precio,
                'resta',
                'jardin'
            );

            $stmt = $this->db->prepare(
                'INSERT INTO pareja_inventario
                    (pareja_id, item_clave, comprado_por_id, evento_id)
                 VALUES
                    (:pareja_id, :clave, :comprado_por_id, :evento_id)'
            );
            $stmt->bindValue(':pareja_id', $pareja['id'], PDO::PARAM_INT);
            $stmt->bindValue(':clave', $clave, PDO::PARAM_STR);
            $stmt->bindValue(':comprado_por_id', $usuarioId, PDO::PARAM_INT);
            $stmt->bindValue(':evento_id', $eventoId, PDO::PARAM_INT);
            $stmt->execute();

            $this->db->commit();
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }

            throw $e;
        }

        return [
            'item' => $item,
            'evento_id' => $eventoId,
            'saldo' => (new Balance($this->db))->getSaldoUsuario($usuarioId),
            'estado' => $this->getEstado($usuarioId),
        ];
    }

    /**
     * Indica si la pareja ya tiene un artículo.
     */
    public function tiene(int $parejaId, string $clave): bool
    {
        $stmt = $this->db->prepare(
            'SELECT id FROM pareja_inventario
             WHERE pareja_id = :pareja_id AND item_clave = :clave
             LIMIT 1'
        );
        $stmt->bindValue(':pareja_id', $parejaId, PDO::PARAM_INT);
        $stmt->bindValue(':clave', strtolower(trim($clave)), PDO::PARAM_STR);
        $stmt->execute();

        return $stmt->fetchColumn() !== false;
    }

    /**
     * @return array{id: int, usuario_1_id: int, usuario_2_id: int}
     */
    private function getPareja(int $usuarioId): array
    {
        $pareja = (new Couple($this->db))->getParejaDeUsuario($usuarioId);

        if ($pareja === null) {
            throw new ApiException('Debes vincular tu pareja antes de usar el jardín.', 403);
        }

        return [
            'id' => $pareja['id'],
            'usuario_1_id' => $pareja['usuario_1_id'],
            'usuario_2_id' => $pareja['usuario_2_id'],
        ];
    }

    /**
     * @param array<string, mixed> $item
     * @return array<string, mixed>
     */
    private static function normalizarItem(array $item): array
    {
        $item['precio'] = (int) $item['precio'];
        $item['activo'] = User::esActivo($item['activo'] ?? true);

        return $item;
    }

    /**
     * @param array<string, mixed> $item
     * @return array<string, mixed>
     */
    private static function normalizarInventario(array $item): array
    {
        foreach (['id', 'pareja_id', 'comprado_por_id', 'evento_id', 'precio'] as $campo) {
            if (array_key_exists($campo, $item)) {
                $item[$campo] = $item[$campo] === null ? null : (int) $item[$campo];
            }
        }

        return $item;
    }
}
