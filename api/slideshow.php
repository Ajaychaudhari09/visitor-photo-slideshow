<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

$pdo = getDb();
$rows = $pdo->query(
    'SELECT p.id, p.visitor_id, p.created_at, v.display_name, v.last_active_at,
            COALESCE(ROUND(AVG(r.stars), 1), 0) AS avg_stars,
            COUNT(r.id) AS rating_count
     FROM photos p
     JOIN visitors v ON v.id = p.visitor_id
     LEFT JOIN photo_ratings r ON r.photo_id = p.id
     WHERE p.deleted_at IS NULL AND p.hidden = 0
     GROUP BY p.id, p.visitor_id, p.created_at, v.display_name, v.last_active_at
     ORDER BY p.created_at ASC
     LIMIT 200'
)->fetchAll();

$photos = array_map(fn(array $r) => [
    'id' => $r['id'],
    'url' => 'api/media.php?id=' . urlencode($r['id']),
    'visitor_id' => $r['visitor_id'],
    'visitor_name' => $r['display_name'],
    'visitor_active_at' => $r['last_active_at'],
    'created_at' => $r['created_at'],
    'avg_stars' => (float)$r['avg_stars'],
    'rating_count' => (int)$r['rating_count'],
], $rows);

$scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
$host = $_SERVER['HTTP_HOST'] ?? 'localhost:8000';

jsonResponse([
    'slide_seconds' => SLIDE_SECONDS,
    'public_url' => "{$scheme}://{$host}/",
    'photos' => $photos,
]);
