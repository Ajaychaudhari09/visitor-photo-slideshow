<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

session_start([
    'cookie_httponly' => true,
    'cookie_samesite' => 'Lax',
]);

$expected = getenv('ADMIN_PASSWORD') ?: '';
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'POST') {
    $data = json_decode(file_get_contents('php://input') ?: '{}', true) ?: [];
    $action = (string)($data['action'] ?? '');

    if ($action === 'login') {
        $pass = (string)($data['password'] ?? '');
        if ($expected === '' || !hash_equals($expected, $pass)) {
            jsonError('Admin password is not correct.', 401);
        }
        $_SESSION['lumenwall_admin'] = true;
        jsonResponse(['logged_in' => true]);
    }
    if ($action === 'logout') {
        $_SESSION['lumenwall_admin'] = false;
        jsonResponse(['logged_in' => false]);
    }
    if ($action === 'remove') {
        if (empty($_SESSION['lumenwall_admin'])) {
            jsonError('Admin login required.', 403);
        }
        $id = (string)($data['id'] ?? '');
        $pdo = getDb();
        $stmt = $pdo->prepare('SELECT stored_name FROM photos WHERE id = ? AND deleted_at IS NULL LIMIT 1');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if ($row) {
            @unlink(__DIR__ . '/../data/uploads/' . $row['stored_name']);
            $pdo->prepare('UPDATE photos SET deleted_at = ?, hidden = 1 WHERE id = ?')->execute([utcNow(), $id]);
        }
        jsonResponse(['status' => 'removed']);
    }
}

if (empty($_SESSION['lumenwall_admin'])) {
    jsonResponse(['logged_in' => false, 'enabled' => ($expected !== ''), 'photos' => []]);
}

$pdo = getDb();
$rows = $pdo->query(
    'SELECT p.id, p.created_at, p.deleted_at, p.hidden, v.display_name
     FROM photos p JOIN visitors v ON v.id = p.visitor_id
     ORDER BY p.created_at DESC LIMIT 200'
)->fetchAll();

jsonResponse(['logged_in' => true, 'enabled' => true, 'photos' => $rows]);
