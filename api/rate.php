<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonError('Method not allowed.', 405);
}

$pdo = getDb();
$visitor = currentVisitor($pdo);
if (!$visitor) {
    jsonError('Please sign in or check in before rating a photo.', 401);
}

$data = json_decode(file_get_contents('php://input') ?: '{}', true) ?: [];
$photoId = (string)($data['photo_id'] ?? '');
$stars = (int)($data['stars'] ?? 0);
if ($photoId === '' || $stars < 1 || $stars > 5) {
    jsonError('Rating must be between 1 and 5 stars.');
}

$pdo->prepare(
    'INSERT INTO photo_ratings (id, photo_id, visitor_id, stars, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE stars = VALUES(stars), created_at = VALUES(created_at)'
)->execute([uuid4(), $photoId, $visitor['id'], $stars, utcNow()]);

$avg = $pdo->prepare('SELECT ROUND(AVG(stars), 1) AS avg_stars, COUNT(*) AS total FROM photo_ratings WHERE photo_id = ?');
$avg->execute([$photoId]);
$stats = $avg->fetch();

jsonResponse(['photo_id' => $photoId, 'avg_stars' => (float)$stats['avg_stars'], 'rating_count' => (int)$stats['total']]);
