<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/db.php';

$id = (string)($_GET['id'] ?? '');
if ($id === '') {
    http_response_code(404);
    exit;
}

$pdo = getDb();
$stmt = $pdo->prepare('SELECT stored_name, mime_type FROM photos WHERE id = ? AND deleted_at IS NULL LIMIT 1');
$stmt->execute([$id]);
$row = $stmt->fetch();
if (!$row) {
    http_response_code(404);
    exit;
}

$base = realpath(__DIR__ . '/../data/uploads');
$path = $base ? realpath($base . DIRECTORY_SEPARATOR . $row['stored_name']) : false;
if (!$base || !$path || !str_starts_with($path, $base) || !is_file($path)) {
    http_response_code(404);
    exit;
}

header('X-Content-Type-Options: nosniff');
header('Content-Type: ' . $row['mime_type']);
header('Cache-Control: public, max-age=3600');
readfile($path);
