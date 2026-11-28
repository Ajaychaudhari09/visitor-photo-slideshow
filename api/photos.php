<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

$pdo = getDb();
$visitor = currentVisitor($pdo);
if (!$visitor) {
    jsonError('Please check in with your name and consent first.', 401);
}

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'DELETE') {
    $now = utcNow();
    $uploadDir = realpath(__DIR__ . '/../data/uploads') ?: (__DIR__ . '/../data/uploads');
    if (!empty($_GET['all'])) {
        $rows = $pdo->prepare('SELECT id, stored_name FROM photos WHERE visitor_id = ? AND deleted_at IS NULL');
        $rows->execute([$visitor['id']]);
        foreach ($rows->fetchAll() as $r) {
            @unlink($uploadDir . DIRECTORY_SEPARATOR . $r['stored_name']);
        }
        $pdo->prepare('UPDATE photos SET deleted_at = ? WHERE visitor_id = ? AND deleted_at IS NULL')
            ->execute([$now, $visitor['id']]);
        jsonResponse(['status' => 'deleted_all']);
    }

    $id = (string)($_GET['id'] ?? '');
    if ($id === '') {
        jsonError('Photo id is required.');
    }
    $stmt = $pdo->prepare('SELECT id, stored_name FROM photos WHERE id = ? AND visitor_id = ? AND deleted_at IS NULL LIMIT 1');
    $stmt->execute([$id, $visitor['id']]);
    $row = $stmt->fetch();
    if (!$row) {
        jsonError('Photo not found.', 404);
    }
    @unlink($uploadDir . DIRECTORY_SEPARATOR . $row['stored_name']);
    $pdo->prepare('UPDATE photos SET deleted_at = ? WHERE id = ?')->execute([$now, $id]);
    jsonResponse(['status' => 'deleted', 'id' => $id]);
}

if ($method !== 'POST') {
    jsonError('Method not allowed.', 405);
}

if (empty($_FILES['photo']) || $_FILES['photo']['error'] !== UPLOAD_ERR_OK) {
    jsonError('No valid photo file received.');
}

$file = $_FILES['photo'];
$maxBytes = MAX_UPLOAD_MB * 1024 * 1024;
if ($file['size'] <= 0 || $file['size'] > $maxBytes) {
    jsonError('Each photo must be between 1 byte and ' . MAX_UPLOAD_MB . ' MB.', 413);
}

$raw = file_get_contents($file['tmp_name']);
if ($raw === false) {
    jsonError('Could not read uploaded file.');
}

$finfo = new finfo(FILEINFO_MIME_TYPE);
$mime = $finfo->buffer($raw);
$allowed = ['image/jpeg' => '.jpg', 'image/png' => '.png', 'image/webp' => '.webp'];
if (!isset($allowed[$mime])) {
    jsonError('Only JPG, PNG, and WEBP photos are allowed.');
}

$info = @getimagesizefromstring($raw);
if ($info === false || $info[0] <= 0 || $info[1] <= 0 || ($info[0] * $info[1]) > 25000000) {
    jsonError('Invalid or oversized image dimensions.');
}

// Re-encode via GD to strip all EXIF/GPS metadata
$img = @imagecreatefromstring($raw);
if ($img === false) {
    jsonError('Corrupted image file.');
}
$w = imagesx($img);
$h = imagesy($img);

$uploadDir = __DIR__ . '/../data/uploads';
if (!is_dir($uploadDir)) {
    mkdir($uploadDir, 0755, true);
}

$photoId = uuid4();
$storedName = $photoId . $allowed[$mime];
$tmpPath = $uploadDir . '/.' . $storedName . '.tmp';
$finalPath = $uploadDir . '/' . $storedName;

$saved = match ($mime) {
    'image/jpeg' => imagejpeg($img, $tmpPath, 88),
    'image/png' => imagepng($img, $tmpPath),
    'image/webp' => imagewebp($img, $tmpPath, 88),
};
imagedestroy($img);

if (!$saved || !rename($tmpPath, $finalPath)) {
    @unlink($tmpPath);
    jsonError('Could not save photo.', 500);
}

$now = utcNow();
try {
    $pdo->beginTransaction();
    $lockStmt = $pdo->prepare('SELECT id FROM visitors WHERE id = ? FOR UPDATE');
    $lockStmt->execute([$visitor['id']]);

    $cntStmt = $pdo->prepare('SELECT COUNT(*) FROM photos WHERE visitor_id = ? AND deleted_at IS NULL AND hidden = 0');
    $cntStmt->execute([$visitor['id']]);
    if ((int)$cntStmt->fetchColumn() >= MAX_PHOTOS_PER_VISITOR) {
        $pdo->rollBack();
        @unlink($finalPath);
        jsonError('You can share up to ' . MAX_PHOTOS_PER_VISITOR . ' photos. Remove one to add another.', 409);
    }

    $pdo->prepare(
        'INSERT INTO photos (id, visitor_id, stored_name, mime_type, width, height, hidden, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)'
    )->execute([$photoId, $visitor['id'], $storedName, $mime, $w, $h, $now]);
    $pdo->prepare('UPDATE visitors SET last_active_at = ? WHERE id = ?')->execute([$now, $visitor['id']]);
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    @unlink($finalPath);
    jsonError('Database error saving photo.', 500);
}

jsonResponse([
    'photo' => [
        'id' => $photoId,
        'url' => 'api/media.php?id=' . urlencode($photoId),
        'created_at' => $now,
    ],
], 201);
