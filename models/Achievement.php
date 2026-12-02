<?php
declare(strict_types=1);

/**
 * Logros de una pareja calculados al vuelo.
 *
 * No se guardan en base de datos: se recalculan con los datos reales cada vez
 * que se consultan. Se usa la racha máxima para que un logro no vuelva a
 * bloquearse si la racha actual baja.
 */
class Achievement
{
    private PDO $db;

    public function __construct(PDO $db)
    {
        $this->db = $db;
    }

    /**
     * Devuelve los logros de la pareja con su estado de desbloqueo.
     *
     * @return array<int, array<string, mixed>>
     */
    public function getLogros(int $parejaId): array
    {
        $rachaMaxima = $this->getRachaIndividualMaxima($parejaId);
        $cuidados = $this->getTotalCheckins($parejaId);
        $diasJuntos = $this->getDiasCompletos($parejaId);
        $coleccion = $this->getArticulosInventario($parejaId);

        return [
            $this->logro(
                'first-care',
                'Primer cuidado',
                'Cuidar una planta por primera vez',
                '🌱',
                $cuidados,
                1
            ),
            $this->logro(
                'week',
                'Una semana creciendo',
                'Conseguir una racha de 7 días',
                '🌼',
                $rachaMaxima,
                7
            ),
            $this->logro(
                'together',
                'En equipo',
                'Cuidar el jardín juntos',
                '💕',
                $diasJuntos,
                1
            ),
            $this->logro(
                'month',
                'Un mes de constancia',
                'Alcanzar 30 días de racha',
                '🏵️',
                $rachaMaxima,
                30
            ),
            $this->logro(
                'collector',
                'Pequeños coleccionistas',
                'Comprar 3 elementos en la tienda',
                '🪴',
                $coleccion,
                3
            ),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function logro(
        string $id,
        string $titulo,
        string $detalle,
        string $emoji,
        int $progreso,
        int $objetivo
    ): array {
        return [
            'id' => $id,
            'titulo' => $titulo,
            'detalle' => $detalle,
            'emoji' => $emoji,
            'desbloqueado' => $progreso >= $objetivo,
            'progreso' => min($progreso, $objetivo),
            'objetivo' => $objetivo,
        ];
    }

    /**
     * Racha individual más alta de la pareja.
     *
     * Se calcula a partir de los cuidados reales de cada persona para que el
     * logro no dependa de la racha compartida.
     */
    private function getRachaIndividualMaxima(int $parejaId): int
    {
        $stmt = $this->db->prepare(
            'SELECT usuario_id, fecha
             FROM pareja_streak_checkins
             WHERE pareja_id = :pareja_id
             ORDER BY usuario_id ASC, fecha ASC'
        );
        $stmt->bindValue(':pareja_id', $parejaId, PDO::PARAM_INT);
        $stmt->execute();

        $fechasPorUsuario = [];

        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $fila) {
            $fechasPorUsuario[(int) $fila['usuario_id']][] = (string) $fila['fecha'];
        }

        $maxima = 0;

        foreach ($fechasPorUsuario as $fechas) {
            $actual = 1;
            $maximaUsuario = 1;

            for ($i = 1; $i < count($fechas); $i++) {
                if ($this->diferenciaDias($fechas[$i - 1], $fechas[$i]) === 1) {
                    $actual++;
                } else {
                    $actual = 1;
                }

                $maximaUsuario = max($maximaUsuario, $actual);
            }

            $maxima = max($maxima, $maximaUsuario);
        }

        return $maxima;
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

    private function getTotalCheckins(int $parejaId): int
    {
        $stmt = $this->db->prepare(
            'SELECT COUNT(*)
             FROM pareja_streak_checkins
             WHERE pareja_id = :pareja_id'
        );
        $stmt->bindValue(':pareja_id', $parejaId, PDO::PARAM_INT);
        $stmt->execute();

        return (int) $stmt->fetchColumn();
    }

    /**
     * Días en los que los dos miembros entraron a cuidar el jardín.
     */
    private function getDiasCompletos(int $parejaId): int
    {
        $stmt = $this->db->prepare(
            'SELECT COUNT(*)
             FROM (
                 SELECT fecha
                 FROM pareja_streak_checkins
                 WHERE pareja_id = :pareja_id
                 GROUP BY fecha
                 HAVING COUNT(DISTINCT usuario_id) >= 2
             ) AS dias'
        );
        $stmt->bindValue(':pareja_id', $parejaId, PDO::PARAM_INT);
        $stmt->execute();

        return (int) $stmt->fetchColumn();
    }

    /**
     * Artículos distintos que la pareja tiene en el inventario del jardín.
     */
    private function getArticulosInventario(int $parejaId): int
    {
        $stmt = $this->db->prepare(
            'SELECT COUNT(DISTINCT item_clave)
             FROM pareja_inventario
             WHERE pareja_id = :pareja_id'
        );
        $stmt->bindValue(':pareja_id', $parejaId, PDO::PARAM_INT);
        $stmt->execute();

        return (int) $stmt->fetchColumn();
    }
}
