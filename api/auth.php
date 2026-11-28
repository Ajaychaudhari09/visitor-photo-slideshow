<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonError('Method not allowed.', 405);
}

$data = json_decode(file_get_contents('php://input') ?: '{}', true) ?: [];
$action = (string)($data['action'] ?? '');
$email = strtolower(trim((string)($data['email'] ?? '')));
$password = (string)($data['password'] ?? '');
$name = trim((string)($data['name'] ?? ''));

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    jsonError('Please enter a valid email address.');
}
if (strlen($password) < 6) {
    jsonError('Password must be at least 6 characters.');
}

$pdo = getDb();
$now = utcNow();

if ($action === 'signup') {
    if (mb_strlen($name) < 1 || mb_strlen($name) > 40) {
        jsonError('Name must be between 1 and 40 characters.');
    }
    $exists = $pdo->prepare('SELECT id FROM visitors WHERE email = ? LIMIT 1');
    $exists->execute([$email]);
    if ($exists->fetch()) {
        jsonError('An account with this email already exists. Please sign in.', 409);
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
    jsonResponse(['status' => 'signed_up', 'visitor' => ['name' => $name, 'email' => $email]], 201);
}

if ($action === 'login') {
    $stmt = $pdo->prepare('SELECT id, display_name, password_hash FROM visitors WHERE email = ? LIMIT 1');
    $stmt->execute([$email]);
    $user = $stmt->fetch();
    if (!$user || !$user['password_hash'] || !password_verify($password, $user['password_hash'])) {
        jsonError('Invalid email or password.', 401);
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
    jsonResponse(['status' => 'logged_in', 'visitor' => ['name' => $user['display_name'], 'email' => $email]]);
}

jsonError('Unknown auth action.');
