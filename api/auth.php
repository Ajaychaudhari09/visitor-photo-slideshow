<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonError('Method not allowed.', 405);
}

$data = json_decode(file_get_contents('php://input') ?: '{}', true) ?: [];
$action = (string)($data['action'] ?? '');

if ($action === 'logout') {
    setcookie(VISITOR_COOKIE, '', [
        'expires' => time() - 3600,
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Lax',
        'secure' => (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'),
    ]);
    jsonResponse(['status' => 'logged_out']);
}

$pdo = getDb();
$now = utcNow();

if ($action === 'signup') {
    $name = trim((string)($data['name'] ?? ''));
    $emailRaw = strtolower(trim((string)($data['email'] ?? '')));
    $email = $emailRaw !== '' ? $emailRaw : null;
    $password = (string)($data['password'] ?? '');
    $consent = ($data['consent'] ?? true) === true;

    if (mb_strlen($name) < 2 || mb_strlen($name) > 40) {
        jsonError('Name must be between 2 and 40 characters.');
    }
    if ($email !== null && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        jsonError('Please enter a valid email address or leave it blank.');
    }
    if (strlen($password) < 6) {
        jsonError('Password must be at least 6 characters.');
    }
    if (!$consent) {
        jsonError('Please confirm public display consent to join LumenWall.');
    }

    $dupName = $pdo->prepare('SELECT id FROM visitors WHERE LOWER(display_name) = LOWER(?) LIMIT 1');
    $dupName->execute([$name]);
    if ($dupName->fetch()) {
        jsonError('That visitor name is already registered. If this is you, please sign in with your name and password.', 409);
    }

    if ($email !== null) {
        $dupEmail = $pdo->prepare('SELECT id FROM visitors WHERE LOWER(email) = LOWER(?) LIMIT 1');
        $dupEmail->execute([$email]);
        if ($dupEmail->fetch()) {
            jsonError('An account with this email already exists. Please sign in.', 409);
        }
    }

    $vid = uuid4();
    $rawToken = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
    $pdo->prepare(
        'INSERT INTO visitors (id, display_name, email, password_hash, token_hash, consent_at, created_at, last_active_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )->execute([$vid, $name, $email, password_hash($password, PASSWORD_DEFAULT), hash('sha256', $rawToken), $now, $now, $now]);

    setcookie(VISITOR_COOKIE, $rawToken, [
        'expires' => time() + 86400 * 30,
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Lax',
        'secure' => (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'),
    ]);

    jsonResponse([
        'status' => 'signed_up',
        'visitor' => ['name' => $name, 'email' => $email, 'returning' => false],
        'photos' => [],
        'limits' => appLimits(),
    ], 201);
}

if ($action === 'login') {
    $identifier = trim((string)($data['identifier'] ?? $data['name'] ?? $data['email'] ?? ''));
    $password = (string)($data['password'] ?? '');

    if ($identifier === '' || strlen($password) < 6) {
        jsonError('Enter your visitor name (or email) and password (at least 6 characters).');
    }

    $stmt = $pdo->prepare(
        'SELECT id, display_name, email, password_hash
         FROM visitors
         WHERE LOWER(display_name) = LOWER(?) OR LOWER(email) = LOWER(?)
         LIMIT 1'
    );
    $stmt->execute([$identifier, $identifier]);
    $user = $stmt->fetch();

    if (!$user || empty($user['password_hash']) || !password_verify($password, $user['password_hash'])) {
        jsonError('Invalid name/email or password.', 401);
    }

    $rawToken = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
    $pdo->prepare('UPDATE visitors SET token_hash = ?, last_active_at = ? WHERE id = ?')
        ->execute([hash('sha256', $rawToken), $now, $user['id']]);

    setcookie(VISITOR_COOKIE, $rawToken, [
        'expires' => time() + 86400 * 30,
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Lax',
        'secure' => (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'),
    ]);

    $pStmt = $pdo->prepare(
        'SELECT id, created_at FROM photos WHERE visitor_id = ? AND deleted_at IS NULL AND hidden = 0 ORDER BY created_at ASC'
    );
    $pStmt->execute([$user['id']]);
    $photos = array_map(
        fn(array $r) => ['id' => $r['id'], 'url' => 'api/media.php?id=' . urlencode($r['id']), 'created_at' => $r['created_at']],
        $pStmt->fetchAll()
    );

    jsonResponse([
        'status' => 'logged_in',
        'visitor' => ['name' => $user['display_name'], 'email' => $user['email'], 'returning' => true],
        'photos' => $photos,
        'limits' => appLimits(),
    ]);
}

jsonError('Unknown auth action.');
