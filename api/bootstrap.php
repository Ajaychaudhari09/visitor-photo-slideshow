<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: same-origin');
header('Cache-Control: no-store');

const VISITOR_COOKIE = 'visitor_token';
const MAX_PHOTOS_PER_VISITOR = 10;
const MAX_UPLOAD_MB = 5;
const SLIDE_SECONDS = 8;
const PHOTO_RETENTION_DAYS = 7;

function jsonResponse(array $data, int $status = 200): never {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_SLASHES);
    exit;
}

function jsonError(string $message, int $status = 400): never {
    jsonResponse(['error' => $message], $status);
}

function uuid4(): string {
    $data = random_bytes(16);
    $data[6] = chr((ord($data[6]) & 0x0f) | 0x40);
    $data[8] = chr((ord($data[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($data), 4));
}

function utcNow(): string {
    return (new DateTimeImmutable('now', new DateTimeZone('UTC')))->format('Y-m-d H:i:s.u');
}

function currentVisitor(PDO $pdo): ?array {
    $token = $_COOKIE[VISITOR_COOKIE] ?? '';
    if ($token === '') {
        return null;
    }
    $hash = hash('sha256', $token);
    $stmt = $pdo->prepare('SELECT * FROM visitors WHERE token_hash = ? LIMIT 1');
    $stmt->execute([$hash]);
    $row = $stmt->fetch();
    return $row ?: null;
}

function appLimits(): array {
    return [
        'max_photos' => MAX_PHOTOS_PER_VISITOR,
        'max_mb' => MAX_UPLOAD_MB,
        'slide_seconds' => SLIDE_SECONDS,
        'retention_days' => PHOTO_RETENTION_DAYS,
    ];
}
