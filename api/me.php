<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

$pdo = getDb();
$visitor = currentVisitor($pdo);
if (!$visitor) {
    jsonResponse(['visitor' => null, 'photos' => [], 'limits' => appLimits()]);
}

$stmt = $pdo->prepare(
    'SELECT id, created_at FROM photos WHERE visitor_id = ? AND deleted_at IS NULL AND hidden = 0 ORDER BY created_at ASC'
);
$stmt->execute([$visitor['id']]);
$photos = array_map(
    fn(array $r) => ['id' => $r['id'], 'url' => 'api/media.php?id=' . urlencode($r['id']), 'created_at' => $r['created_at']],
    $stmt->fetchAll()
);

jsonResponse([
    'visitor' => ['name' => $visitor['display_name'], 'returning' => true],
    'photos' => $photos,
    'limits' => appLimits(),
]);
