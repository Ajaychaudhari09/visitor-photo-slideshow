<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonError('Method not allowed.', 405);
}

$data = json_decode(file_get_contents('php://input') ?: '{}', true) ?: [];
$name = trim((string)($data['name'] ?? ''));
if (mb_strlen($name) < 1 || mb_strlen($name) > 40) {
    jsonError('Enter a name between 1 and 40 characters.');
}
if (($data['consent'] ?? false) !== true) {
    jsonError('Please tick the box to agree that your photos may be shown on the display.');
}

$pdo = getDb();
$now = utcNow();
$visitor = currentVisitor($pdo);
$returning = $visitor !== null;

if ($visitor) {
    $vid = $visitor['id'];
    $pdo->prepare('UPDATE visitors SET display_name = ?, consent_at = ?, last_active_at = ? WHERE id = ?')
        ->execute([$name, $now, $now, $vid]);
} else {
    $vid = uuid4();
    $rawToken = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
    $pdo->prepare(
        'INSERT INTO visitors (id, display_name, token_hash, consent_at, created_at, last_active_at) VALUES (?, ?, ?, ?, ?, ?)'
    )->execute([$vid, $name, hash('sha256', $rawToken), $now, $now, $now]);

    setcookie(VISITOR_COOKIE, $rawToken, [
        'expires' => time() + 86400 * 30,
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Lax',
        'secure' => (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'),
    ]);
}

$stmt = $pdo->prepare(
    'SELECT id, created_at FROM photos WHERE visitor_id = ? AND deleted_at IS NULL AND hidden = 0 ORDER BY created_at ASC'
);
$stmt->execute([$vid]);
$photos = array_map(
    fn(array $r) => ['id' => $r['id'], 'url' => 'api/media.php?id=' . urlencode($r['id']), 'created_at' => $r['created_at']],
    $stmt->fetchAll()
);

jsonResponse([
    'visitor' => ['name' => $name, 'returning' => $returning],
    'photos' => $photos,
    'limits' => appLimits(),
]);
