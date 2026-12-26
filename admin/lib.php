<?php
/**
 * Админка блока «Цены» — библиотека (PHP 7.4+).
 * Напрямую из браузера не вызывается (закрыт .htaccess).
 */
declare(strict_types=1);

if (!defined('ADMIN_DIR')) {
    define('ADMIN_DIR', __DIR__);
}

if (!class_exists('AdError')) {
    class AdError extends RuntimeException
    {
    }

    class AdConflict extends RuntimeException
    {
        /** @var string */
        public $currentHash = '';
        /** @var int */
        public $mtime = 0;
    }
}

const AD_MAX_BODY = 262144;          // 256 КБ на запрос сохранения
const AD_PASSWORD_MIN = 8;
const AD_PASSWORD_MAX = 72;

/* --------------------------------------------------------------------------
   Конфигурация и служебные пути
   -------------------------------------------------------------------------- */

function ad_defaults(): array
{
    return array(
        'data_file' => '',
        'storage_dir' => '',
        'site_url' => '../',
        'site_anchor' => '#prices',
        'timezone' => 'Europe/Moscow',
        'session_idle_minutes' => 240,
        'max_cards' => 12,
        'max_features' => 30,
        'backups_keep' => 30,
        'login_max_failures' => 5,
        'login_lock_minutes' => 10,
    );
}

/** Абсолютный путь: относительный считается от папки admin/. */
function ad_abs_path(string $path): string
{
    $path = str_replace('\\', '/', $path);
    if ($path === '') {
        return $path;
    }
    if ($path[0] === '/' || preg_match('~^[A-Za-z]:/~', $path)) {
        return $path;
    }
    return str_replace('\\', '/', ADMIN_DIR) . '/' . $path;
}

/** Конфиг или null, если admin/config.php ещё не создан. */
function ad_config(): ?array
{
    $file = ADMIN_DIR . '/config.php';
    if (!is_file($file)) {
        return null;
    }
    $raw = require $file;
    if (!is_array($raw)) {
        return null;
    }
    $cfg = array_merge(ad_defaults(), $raw);
    if (!is_string($cfg['data_file']) || trim($cfg['data_file']) === '') {
        return null;
    }
    if (!is_string($cfg['storage_dir']) || trim($cfg['storage_dir']) === '') {
        $cfg['storage_dir'] = ADMIN_DIR . '/storage';
    }
    $cfg['data_file'] = ad_abs_path($cfg['data_file']);
    $cfg['storage_dir'] = ad_abs_path($cfg['storage_dir']);
    $cfg['site_url'] = is_string($cfg['site_url']) ? $cfg['site_url'] : '../';
    $cfg['site_anchor'] = is_string($cfg['site_anchor']) ? $cfg['site_anchor'] : '';
    $cfg['max_cards'] = max(1, (int)$cfg['max_cards']);
    $cfg['max_features'] = max(1, (int)$cfg['max_features']);
    $cfg['backups_keep'] = max(1, (int)$cfg['backups_keep']);
    $cfg['session_idle_minutes'] = max(5, (int)$cfg['session_idle_minutes']);
    $cfg['login_max_failures'] = max(1, (int)$cfg['login_max_failures']);
    $cfg['login_lock_minutes'] = max(1, (int)$cfg['login_lock_minutes']);
    return $cfg;
}

/** Создаёт папку хранилища и закрывает её от веба (если она внутри сайта). */
function ad_ensure_storage(array $cfg): void
{
    $dir = $cfg['storage_dir'];
    foreach (array($dir, $dir . '/backups') as $d) {
        if (!is_dir($d)) {
            @mkdir($d, 0700, true);
        }
        if (!is_dir($d) || !is_writable($d)) {
            throw new AdError('Папка для данных админки недоступна для записи: ' . $d);
        }
    }
    $ht = $dir . '/.htaccess';
    if (!is_file($ht)) {
        @file_put_contents(
            $ht,
            "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n"
            . "<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n"
        );
    }
    if (!is_file($dir . '/index.html')) {
        @file_put_contents($dir . '/index.html', '');
    }
}

/* --------------------------------------------------------------------------
   Мелкие помощники
   -------------------------------------------------------------------------- */

function ad_e($value): string
{
    return htmlspecialchars((string)$value, ENT_QUOTES, 'UTF-8');
}

function ad_json_out($data, int $code = 200): void
{
    if (!headers_sent()) {
        http_response_code($code);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store, max-age=0');
        header('X-Content-Type-Options: nosniff');
    }
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function ad_redirect(string $to): void
{
    header('Location: ' . $to, true, 303);
    exit;
}

function ad_is_https(): bool
{
    if (!empty($_SERVER['HTTPS']) && strtolower((string)$_SERVER['HTTPS']) !== 'off') {
        return true;
    }
    if (isset($_SERVER['SERVER_PORT']) && (int)$_SERVER['SERVER_PORT'] === 443) {
        return true;
    }
    if (!empty($_SERVER['HTTP_X_FORWARDED_PROTO']) && strtolower((string)$_SERVER['HTTP_X_FORWARDED_PROTO']) === 'https') {
        return true;
    }
    return false;
}

/** Атомарная запись файла: временный файл в той же папке + rename. */
function ad_atomic_write(string $file, string $contents, int $mode = 0644): bool
{
    $dir = dirname($file);
    if (!is_dir($dir) || !is_writable($dir)) {
        return false;
    }
    $tmp = $dir . '/.tmp-' . bin2hex(random_bytes(6));
    $written = @file_put_contents($tmp, $contents, LOCK_EX);
    if ($written === false) {
        return false;
    }
    @chmod($tmp, $mode);
    if (!@rename($tmp, $file)) {
        @unlink($tmp);
        return false;
    }
    return true;
}

/** Текст из формы: обрезаем края, убираем управляющие символы, схлопываем пробелы. */
function ad_clean_text($value): string
{
    if (!is_string($value)) {
        if (is_int($value) || is_float($value)) {
            $value = (string)$value;
        } else {
            return '';
        }
    }
    if (preg_match('//u', $value) !== 1) {
        return ''; // невалидный UTF-8 — считаем поле пустым, сработает проверка
    }
    $value = (string)preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $value);
    $value = (string)preg_replace('/\s+/u', ' ', $value);
    return trim($value);
}

function ad_text_len(string $value): int
{
    if (function_exists('mb_strlen')) {
        return (int)mb_strlen($value, 'UTF-8');
    }
    return (int)preg_match_all('/./us', $value);
}

/* --------------------------------------------------------------------------
   Сессия, CSRF, вход
   -------------------------------------------------------------------------- */

function ad_session_start(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.cookie_httponly', '1');
    session_name('adrenalin_admin');
    session_set_cookie_params(array(
        'lifetime' => 0,
        'path' => '/',
        'domain' => '',
        'secure' => ad_is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ));
    session_start();
    if (empty($_SESSION['csrf']) || !is_string($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(24));
    }
}

function ad_csrf(): string
{
    return isset($_SESSION['csrf']) && is_string($_SESSION['csrf']) ? $_SESSION['csrf'] : '';
}

function ad_csrf_field(): string
{
    return '<input type="hidden" name="csrf" value="' . ad_e(ad_csrf()) . '">';
}

function ad_check_csrf(?string $token = null): bool
{
    if ($token === null) {
        $token = isset($_POST['csrf']) ? (string)$_POST['csrf'] : (isset($_SERVER['HTTP_X_CSRF_TOKEN']) ? (string)$_SERVER['HTTP_X_CSRF_TOKEN'] : '');
    }
    $mine = ad_csrf();
    return $mine !== '' && is_string($token) && $token !== '' && hash_equals($mine, $token);
}

function ad_session_clear(): void
{
    unset($_SESSION['uid'], $_SESSION['last']);
}

/* --------------------------------------------------------------------------
   Пользователи (storage/users.json)
   -------------------------------------------------------------------------- */

function ad_users_path(array $cfg): string
{
    return $cfg['storage_dir'] . '/users.json';
}

function ad_users(array $cfg): array
{
    $file = ad_users_path($cfg);
    if (!is_file($file)) {
        return array();
    }
    $raw = @file_get_contents($file);
    if ($raw === false || $raw === '') {
        return array();
    }
    $decoded = json_decode($raw, true);
    if (!is_array($decoded) || !isset($decoded['users']) || !is_array($decoded['users'])) {
        return array();
    }
    $out = array();
    foreach ($decoded['users'] as $u) {
        if (is_array($u) && isset($u['id'], $u['login'], $u['password_hash'], $u['role'])) {
            $out[] = $u;
        }
    }
    return $out;
}

function ad_users_save(array $cfg, array $users): void
{
    $payload = array('users' => array_values($users));
    $json = json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false || !ad_atomic_write(ad_users_path($cfg), $json . "\n", 0600)) {
        throw new AdError('Не удалось сохранить список пользователей.');
    }
}

function ad_public_user(array $u): array
{
    return array(
        'id' => (string)$u['id'],
        'login' => (string)$u['login'],
        'name' => isset($u['name']) ? (string)$u['name'] : (string)$u['login'],
        'role' => (string)$u['role'],
        'created_at' => isset($u['created_at']) ? (string)$u['created_at'] : '',
    );
}

function ad_find_user(array $cfg, string $id): ?array
{
    foreach (ad_users($cfg) as $u) {
        if ((string)$u['id'] === $id) {
            return $u;
        }
    }
    return null;
}

function ad_current_user(array $cfg): ?array
{
    $uid = isset($_SESSION['uid']) ? (string)$_SESSION['uid'] : '';
    if ($uid === '') {
        return null;
    }
    $idle = (int)$cfg['session_idle_minutes'] * 60;
    $last = isset($_SESSION['last']) ? (int)$_SESSION['last'] : 0;
    if ($last > 0 && time() - $last > $idle) {
        ad_session_clear();
        return null;
    }
    $user = ad_find_user($cfg, $uid);
    if (!$user) {
        ad_session_clear();
        return null;
    }
    $_SESSION['last'] = time();
    return $user;
}

function ad_login_session_start(array $user): void
{
    session_regenerate_id(true);
    $_SESSION['csrf'] = bin2hex(random_bytes(24));
    $_SESSION['uid'] = (string)$user['id'];
    $_SESSION['last'] = time();
}

function ad_valid_login(string $login): bool
{
    return (bool)preg_match('/^[A-Za-z0-9][A-Za-z0-9._-]{2,31}$/', $login);
}

function ad_password_problem(string $password): ?string
{
    $len = ad_text_len($password);
    if ($len < AD_PASSWORD_MIN) {
        return 'Пароль должен быть не короче ' . AD_PASSWORD_MIN . ' символов.';
    }
    if ($len > AD_PASSWORD_MAX) {
        return 'Пароль слишком длинный (максимум ' . AD_PASSWORD_MAX . ' символов).';
    }
    return null;
}

/* --------------------------------------------------------------------------
   Защита от перебора пароля (storage/throttle.json)
   -------------------------------------------------------------------------- */

function ad_throttle_path(array $cfg): string
{
    return $cfg['storage_dir'] . '/throttle.json';
}

function ad_throttle_load(array $cfg): array
{
    $raw = @file_get_contents(ad_throttle_path($cfg));
    $data = $raw ? json_decode($raw, true) : null;
    return is_array($data) ? $data : array();
}

function ad_throttle_save(array $cfg, array $data): void
{
    $cut = time() - 86400;
    foreach ($data as $k => $row) {
        if (!is_array($row) || (int)($row['last'] ?? 0) < $cut) {
            unset($data[$k]);
        }
    }
    @file_put_contents(ad_throttle_path($cfg), json_encode($data), LOCK_EX);
}

function ad_throttle_key(string $login): string
{
    $ip = isset($_SERVER['REMOTE_ADDR']) ? (string)$_SERVER['REMOTE_ADDR'] : '0.0.0.0';
    return sha1($ip . '|' . strtolower($login));
}

/** Сколько секунд ещё ждать (0 — можно пробовать). */
function ad_throttle_remaining(array $cfg, string $login): int
{
    $data = ad_throttle_load($cfg);
    $key = ad_throttle_key($login);
    if (!isset($data[$key]) || !is_array($data[$key])) {
        return 0;
    }
    $row = $data[$key];
    $fails = (int)($row['fails'] ?? 0);
    $last = (int)($row['last'] ?? 0);
    $window = (int)$cfg['login_lock_minutes'] * 60;
    if ($fails >= (int)$cfg['login_max_failures'] && time() - $last < $window) {
        return max(1, $window - (time() - $last));
    }
    return 0;
}

function ad_throttle_fail(array $cfg, string $login): void
{
    $data = ad_throttle_load($cfg);
    $key = ad_throttle_key($login);
    $window = (int)$cfg['login_lock_minutes'] * 60;
    $row = isset($data[$key]) && is_array($data[$key]) ? $data[$key] : array('fails' => 0, 'first' => time(), 'last' => 0);
    if (time() - (int)($row['last'] ?? 0) > $window) {
        $row = array('fails' => 0, 'first' => time(), 'last' => 0);
    }
    $row['fails'] = (int)($row['fails'] ?? 0) + 1;
    $row['last'] = time();
    $data[$key] = $row;
    ad_throttle_save($cfg, $data);
}

function ad_throttle_clear(array $cfg, string $login): void
{
    $data = ad_throttle_load($cfg);
    $key = ad_throttle_key($login);
    if (isset($data[$key])) {
        unset($data[$key]);
        ad_throttle_save($cfg, $data);
    }
}

/* --------------------------------------------------------------------------
   Файл цен: чтение, проверка, запись, бэкапы, журнал
   -------------------------------------------------------------------------- */

function ad_encode_prices(array $data): string
{
    $json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false) {
        throw new AdError('Не удалось закодировать данные в JSON.');
    }
    return str_replace("\r\n", "\n", $json) . "\n";
}

/**
 * Читает data/prices.json.
 * Возвращает: ok(bool), data(array|null), raw(string), hash(string), mtime(int),
 * error(?string: 'missing'|'corrupt'|'unreadable').
 */
function ad_read_prices(array $cfg): array
{
    $file = $cfg['data_file'];
    if (!is_file($file)) {
        return array('ok' => true, 'data' => null, 'raw' => '', 'hash' => '', 'mtime' => 0, 'error' => 'missing');
    }
    $raw = @file_get_contents($file);
    if ($raw === false) {
        return array('ok' => false, 'data' => null, 'raw' => '', 'hash' => '', 'mtime' => 0, 'error' => 'unreadable');
    }
    $decoded = json_decode($raw, true);
    if (!is_array($decoded) || !isset($decoded['items']) || !is_array($decoded['items'])) {
        return array('ok' => false, 'data' => null, 'raw' => $raw, 'hash' => hash('sha256', $raw), 'mtime' => (int)@filemtime($file), 'error' => 'corrupt');
    }
    return array('ok' => true, 'data' => $decoded, 'raw' => $raw, 'hash' => hash('sha256', $raw), 'mtime' => (int)@filemtime($file), 'error' => null);
}

/**
 * Проверяет и нормализует документ цен. Возвращает нормализованный массив или null (ошибки в $errors).
 */
function ad_validate_prices($input, array $cfg, array &$errors): ?array
{
    $errors = array();
    if (!is_array($input)) {
        $errors[] = 'Некорректный формат данных.';
        return null;
    }

    $currencyRaw = isset($input['currency']) && is_string($input['currency']) ? $input['currency'] : "\u{20BD}";
    $currency = ad_clean_text($currencyRaw);
    if ($currency === '') {
        $errors[] = 'Валюта: укажите, например ₽.';
    } elseif (ad_text_len($currency) > 8) {
        $errors[] = 'Валюта: не длиннее 8 символов.';
    }

    $items = isset($input['items']) && is_array($input['items']) ? array_values($input['items']) : null;
    if ($items === null) {
        $errors[] = 'Список карточек отсутствует.';
        return null;
    }
    if (count($items) < 1) {
        $errors[] = 'Нужна хотя бы одна карточка.';
    }
    if (count($items) > $cfg['max_cards']) {
        $errors[] = 'Слишком много карточек: максимум ' . $cfg['max_cards'] . '.';
    }

    $outItems = array();
    $usedIds = array();
    $themes = array('sun', 'navy', 'sky');

    foreach ($items as $i => $item) {
        $n = $i + 1;
        if (!is_array($item)) {
            $errors[] = 'Карточка ' . $n . ': некорректные данные.';
            continue;
        }

        $title = ad_clean_text(isset($item['title']) ? $item['title'] : '');
        if ($title === '') {
            $errors[] = 'Карточка ' . $n . ': укажите название.';
        } elseif (ad_text_len($title) > 80) {
            $errors[] = 'Карточка ' . $n . ': название длиннее 80 символов.';
        }

        $condition = ad_clean_text(isset($item['condition']) ? $item['condition'] : '');
        if (ad_text_len($condition) > 60) {
            $errors[] = 'Карточка ' . $n . ': условие длиннее 60 символов.';
        }

        $priceRaw = isset($item['price']) ? $item['price'] : null;
        $price = null;
        if (is_int($priceRaw) || is_float($priceRaw) || (is_string($priceRaw) && is_numeric(trim($priceRaw)))) {
            $priceNum = (float)$priceRaw;
            if (is_finite($priceNum)) {
                $price = (int)round($priceNum);
            }
        }
        if ($price === null || $price <= 0) {
            $errors[] = 'Карточка ' . $n . ': укажите цену числом больше 0.';
            $price = 0;
        } elseif ($price > 10000000) {
            $errors[] = 'Карточка ' . $n . ': слишком большая цена (максимум 10 000 000).';
        }

        $unit = ad_clean_text(isset($item['unit']) ? $item['unit'] : '');
        if (ad_text_len($unit) > 40) {
            $errors[] = 'Карточка ' . $n . ': подпись к цене длиннее 40 символов.';
        }

        $percentRaw = isset($item['discountPercent']) ? $item['discountPercent'] : 0;
        $percent = 0;
        if (is_int($percentRaw) || is_float($percentRaw) || (is_string($percentRaw) && preg_match('/^\d+$/', trim($percentRaw)))) {
            $percent = (int)$percentRaw;
            if ((float)$percentRaw != (float)$percent) {
                $percent = -1;
            }
        } else {
            $percent = -1;
        }
        if ($percent < 0 || $percent > 99) {
            $errors[] = 'Карточка ' . $n . ': скидка должна быть целым числом от 0 до 99%.';
            $percent = 0;
        }

        $discountLabel = ad_clean_text(isset($item['discountLabel']) ? $item['discountLabel'] : '');
        if (ad_text_len($discountLabel) > 80) {
            $errors[] = 'Карточка ' . $n . ': подпись скидки длиннее 80 символов.';
        }
        if ($percent === 0) {
            $discountLabel = '';
        }

        $theme = isset($item['theme']) && is_string($item['theme']) ? $item['theme'] : 'sun';
        if (!in_array($theme, $themes, true)) {
            $theme = 'sun';
        }

        $features = isset($item['features']) && is_array($item['features']) ? array_values($item['features']) : array();
        if (count($features) > $cfg['max_features']) {
            $errors[] = 'Карточка ' . $n . ': пунктов списка больше ' . $cfg['max_features'] . '.';
            $features = array_slice($features, 0, $cfg['max_features']);
        }
        $outFeatures = array();
        foreach ($features as $fi => $feature) {
            $text = ad_clean_text($feature);
            $fn = $fi + 1;
            if ($text === '') {
                $errors[] = 'Карточка ' . $n . ', пункт ' . $fn . ': пустой текст — заполните или удалите его.';
                continue;
            }
            if (ad_text_len($text) > 400) {
                $errors[] = 'Карточка ' . $n . ', пункт ' . $fn . ': текст длиннее 400 символов.';
            }
            $outFeatures[] = $text;
        }

        // id: только латиница/цифры/дефис/подчёркивание, уникальный
        $id = isset($item['id']) && is_string($item['id']) ? $item['id'] : '';
        if (!preg_match('/^[a-z0-9_-]{1,40}$/', $id)) {
            $id = 'card-' . ($i + 1);
        }
        $base = $id;
        $k = 2;
        while (isset($usedIds[$id])) {
            $id = $base . '-' . $k;
            $k++;
        }
        $usedIds[$id] = true;

        $outItems[] = array(
            'id' => $id,
            'title' => $title,
            'condition' => $condition,
            'price' => $price,
            'unit' => $unit,
            'discountPercent' => $percent,
            'discountLabel' => $discountLabel,
            'theme' => $theme,
            'features' => $outFeatures,
        );
    }

    if ($errors) {
        return null;
    }

    return array(
        'currency' => $currency,
        'items' => $outItems,
    );
}

function ad_backups_dir(array $cfg): string
{
    return $cfg['storage_dir'] . '/backups';
}

function ad_list_backups(array $cfg): array
{
    $dir = ad_backups_dir($cfg);
    $out = array();
    if (!is_dir($dir)) {
        return $out;
    }
    $files = @glob($dir . '/prices-*.json');
    if (!is_array($files)) {
        return $out;
    }
    foreach ($files as $path) {
        if (!is_file($path)) {
            continue;
        }
        $mtime = (int)@filemtime($path);
        $out[] = array(
            'name' => basename($path),
            'size' => (int)@filesize($path),
            'mtime' => $mtime,
            'at' => date('c', $mtime),
        );
    }
    usort($out, static function ($a, $b) {
        if ($a['mtime'] === $b['mtime']) {
            return strcmp($b['name'], $a['name']);
        }
        return $b['mtime'] <=> $a['mtime'];
    });
    return $out;
}

function ad_prune_backups(array $cfg): void
{
    $list = ad_list_backups($cfg);
    $keep = (int)$cfg['backups_keep'];
    if (count($list) <= $keep) {
        return;
    }
    foreach (array_slice($list, $keep) as $row) {
        @unlink(ad_backups_dir($cfg) . '/' . $row['name']);
    }
}

function ad_make_backup(array $cfg, string $raw, string $tag = 'save'): string
{
    // Микросекунды в имени: бэкапы, созданные в одну секунду, всё равно сортируются по порядку
    $mt = microtime(true);
    $sec = (int)floor($mt);
    $usec = min(999999, max(0, (int)round(($mt - $sec) * 1000000)));
    $name = 'prices-' . date('Ymd-His', $sec) . '-' . sprintf('%06d', $usec) . '.json';
    if (!ad_atomic_write(ad_backups_dir($cfg) . '/' . $name, $raw, 0600)) {
        throw new AdError('Не удалось создать резервную копию перед сохранением.');
    }
    return $name;
}

function ad_log(array $cfg, array $user, string $action, string $note = ''): void
{
    $line = json_encode(array(
        'at' => date('c'),
        'login' => isset($user['login']) ? (string)$user['login'] : '',
        'name' => isset($user['name']) ? (string)$user['name'] : '',
        'action' => $action,
        'note' => $note,
    ), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($line !== false) {
        @file_put_contents($cfg['storage_dir'] . '/history.log', $line . "\n", FILE_APPEND | LOCK_EX);
    }
}

function ad_history(array $cfg, int $limit = 40): array
{
    $file = $cfg['storage_dir'] . '/history.log';
    if (!is_file($file)) {
        return array();
    }
    $lines = @file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if (!is_array($lines)) {
        return array();
    }
    $lines = array_slice($lines, -$limit);
    $out = array();
    foreach (array_reverse($lines) as $line) {
        $row = json_decode($line, true);
        if (!is_array($row)) {
            continue;
        }
        $ts = isset($row['at']) ? strtotime((string)$row['at']) : 0;
        $out[] = array(
            'at' => (string)($row['at'] ?? ''),
            'ts' => $ts ?: 0,
            'login' => (string)($row['login'] ?? ''),
            'name' => (string)($row['name'] ?? ''),
            'action' => (string)($row['action'] ?? ''),
            'note' => (string)($row['note'] ?? ''),
        );
    }
    return $out;
}

/**
 * Запись нового содержимого файла цен с блокировкой, проверкой версии и бэкапом.
 * @throws AdConflict|AdError
 */
function ad_write_prices(array $cfg, array $user, array $data, string $baseHash, string $action, string $note = ''): array
{
    $file = $cfg['data_file'];
    $lockFile = $cfg['storage_dir'] . '/save.lock';
    $lock = @fopen($lockFile, 'c');
    if (!$lock) {
        throw new AdError('Не удалось открыть файл блокировки. Проверьте права на папку данных.');
    }
    try {
        if (!flock($lock, LOCK_EX)) {
            throw new AdError('Не удалось заблокировать файл цен. Попробуйте ещё раз.');
        }

        $currentRaw = '';
        if (is_file($file)) {
            $read = @file_get_contents($file);
            if ($read === false) {
                throw new AdError('Не удалось прочитать текущий файл цен.');
            }
            $currentRaw = $read;
        }
        $currentHash = $currentRaw === '' ? '' : hash('sha256', $currentRaw);
        if ($currentHash !== $baseHash) {
            $conflict = new AdConflict('Файл цен уже изменился.');
            $conflict->currentHash = $currentHash;
            $conflict->mtime = is_file($file) ? (int)@filemtime($file) : 0;
            throw $conflict;
        }

        $dir = dirname($file);
        if (!is_dir($dir)) {
            throw new AdError('Папка для файла цен не найдена: ' . $dir);
        }
        if (!is_writable($dir)) {
            throw new AdError('Папка для файла цен недоступна для записи: ' . $dir);
        }

        $backup = null;
        if ($currentRaw !== '') {
            $backup = ad_make_backup($cfg, $currentRaw, $action);
        }

        $out = ad_encode_prices($data);
        if (!ad_atomic_write($file, $out, 0644)) {
            throw new AdError('Не удалось сохранить файл цен. Проверьте права на запись.');
        }

        $newHash = hash('sha256', $out);
        if ($note === '') {
            $note = 'Карточек: ' . count($data['items']);
        }
        ad_log($cfg, $user, $action, $note);
        ad_prune_backups($cfg);

        return array('hash' => $newHash, 'backup' => $backup);
    } finally {
        @flock($lock, LOCK_UN);
        @fclose($lock);
    }
}

/** Документ по умолчанию, если файла цен ещё нет. */
function ad_empty_document(): array
{
    return array(
        'currency' => "\u{20BD}",
        'items' => array(
            array(
                'id' => 'card-1',
                'title' => '',
                'condition' => '',
                'price' => 0,
                'unit' => 'с игрока',
                'discountPercent' => 0,
                'discountLabel' => '',
                'theme' => 'sun',
                'features' => array(''),
            ),
        ),
    );
}

/* --------------------------------------------------------------------------
   HTML-страницы (вход, первичная настройка, установка)
   -------------------------------------------------------------------------- */

function ad_page_head(string $title, string $bodyClass = ''): void
{
    if (!headers_sent()) {
        header('Content-Type: text/html; charset=utf-8');
        header('Cache-Control: no-store, max-age=0');
        header('X-Frame-Options: DENY');
        header('X-Content-Type-Options: nosniff');
        header('Referrer-Policy: no-referrer');
    }
    echo '<!doctype html>' . "\n";
    echo '<html lang="ru">' . "\n<head>\n";
    echo '<meta charset="utf-8">' . "\n";
    echo '<meta name="viewport" content="width=device-width, initial-scale=1">' . "\n";
    echo '<meta name="robots" content="noindex, nofollow">' . "\n";
    echo '<title>' . ad_e($title) . '</title>' . "\n";
    echo '<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 32 32\'%3E%3Ccircle cx=\'16\' cy=\'16\' r=\'15\' fill=\'%23003153\'/%3E%3Ccircle cx=\'16\' cy=\'16\' r=\'6\' fill=\'%23FFD866\'/%3E%3C/svg%3E">' . "\n";
    echo '<link rel="stylesheet" href="assets/admin.css?v=1">' . "\n";
    echo '</head>' . "\n";
    echo '<body class="' . ad_e($bodyClass) . '">' . "\n";
}

function ad_page_foot(bool $withScript = false): void
{
    if ($withScript) {
        echo '<script src="assets/admin.js?v=1" defer></script>' . "\n";
    }
    echo '</body>' . "\n</html>\n";
}

function ad_render_page_message(string $title, string $text, int $code = 200): void
{
    http_response_code($code);
    ad_page_head($title, 'auth-body');
    echo '<main class="auth-wrap"><section class="auth-card">';
    echo '<div class="brand">Лазертаг-клуб «Адреналин»</div>';
    echo '<h1 class="auth-title">' . ad_e($title) . '</h1>';
    echo '<p class="auth-text">' . $text . '</p>';
    echo '</section></main>';
    ad_page_foot();
    exit;
}
