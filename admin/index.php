<?php
/**
 * Админка блока «Цены» — точка входа (PHP 7.4+).
 * Открывается на хостинге: https://домен/admin/
 */
declare(strict_types=1);

require __DIR__ . '/lib.php';

$config = ad_config();
if (!$config) {
    ad_render_page_message(
        'Админка не настроена',
        'На хостинге скопируйте файл <code>admin/config.example.php</code> в <code>admin/config.php</code> '
        . 'и укажите в нём путь к файлам цен и фото. На GitHub Pages админка не работает — ей нужен PHP-хостинг.',
        503
    );
}

date_default_timezone_set($config['timezone'] !== '' ? $config['timezone'] : 'Europe/Moscow');

try {
    ad_ensure_storage($config);
} catch (AdError $e) {
    ad_render_page_message('Ошибка настройки', ad_e($e->getMessage()), 500);
}

ad_session_start();

$method = isset($_SERVER['REQUEST_METHOD']) ? (string)$_SERVER['REQUEST_METHOD'] : 'GET';
$action = isset($_GET['action']) ? (string)$_GET['action'] : '';
$form = isset($_POST['form']) ? (string)$_POST['form'] : '';

if ($action !== '') {
    ad_handle_api($config, $action, $method);
    exit;
}

$users = ad_users($config);

if (!$users) {
    if ($method === 'POST' && $form === 'setup') {
        ad_handle_setup($config);
        exit;
    }
    ad_render_setup($config);
    exit;
}

if ($method === 'POST' && $form === 'login') {
    ad_handle_login($config);
    exit;
}

if ($method === 'POST' && $form === 'logout') {
    ad_handle_logout($config);
    exit;
}

$user = ad_current_user($config);
if (!$user) {
    ad_render_login($config);
    exit;
}

ad_render_app($config, $user);

/* ==========================================================================
   Обработчики форм входа и первичной настройки
   ========================================================================== */

function ad_handle_setup(array $config): void
{
    if (ad_users($config)) {
        ad_redirect('index.php');
    }
    $errors = array();
    if (!ad_check_csrf()) {
        $errors[] = 'Сессия истекла — обновите страницу и попробуйте ещё раз.';
    }
    $name = ad_clean_text(isset($_POST['name']) ? $_POST['name'] : '');
    $login = trim((string)(isset($_POST['login']) ? $_POST['login'] : ''));
    $password = (string)(isset($_POST['password']) ? $_POST['password'] : '');
    $password2 = (string)(isset($_POST['password2']) ? $_POST['password2'] : '');

    if ($name === '') {
        $errors[] = 'Укажите имя (например, «Юлия»).';
    } elseif (ad_text_len($name) > 60) {
        $errors[] = 'Имя длиннее 60 символов.';
    }
    if (!ad_valid_login($login)) {
        $errors[] = 'Логин: 3–32 символа, латиница, цифры, точка, дефис или подчёркивание; начинается с буквы или цифры.';
    }
    $problem = ad_password_problem($password);
    if ($problem !== null) {
        $errors[] = $problem;
    }
    if (!hash_equals($password, $password2)) {
        $errors[] = 'Пароли не совпадают.';
    }

    if ($errors) {
        ad_render_setup($config, $errors, $name, $login, 422);
        return;
    }

    $now = date('c');
    $user = array(
        'id' => 'u_' . bin2hex(random_bytes(6)),
        'login' => $login,
        'name' => $name,
        'role' => 'admin',
        'password_hash' => password_hash($password, PASSWORD_DEFAULT),
        'created_at' => $now,
        'updated_at' => $now,
    );
    try {
        ad_users_save($config, array($user));
    } catch (AdError $e) {
        ad_render_setup($config, array($e->getMessage()), $name, $login, 500);
        return;
    }
    ad_log($config, $user, 'setup', 'Создан первый пользователь (администратор)');
    ad_login_session_start($user);
    ad_redirect('index.php');
}

function ad_handle_login(array $config): void
{
    if (!ad_check_csrf()) {
        ad_render_login($config, 'Сессия истекла — попробуйте ещё раз.', '', 400);
        return;
    }
    $login = trim((string)(isset($_POST['login']) ? $_POST['login'] : ''));
    $password = (string)(isset($_POST['password']) ? $_POST['password'] : '');

    $wait = ad_throttle_remaining($config, $login);
    if ($wait > 0) {
        ad_render_login($config, 'Слишком много попыток входа. Попробуйте через ' . (int)ceil($wait / 60) . ' мин.', $login, 429);
        return;
    }

    $user = null;
    foreach (ad_users($config) as $row) {
        if (strcasecmp((string)$row['login'], $login) === 0) {
            $user = $row;
            break;
        }
    }
    if (!$user || !password_verify($password, (string)$user['password_hash'])) {
        ad_throttle_fail($config, $login);
        ad_render_login($config, 'Неверный логин или пароль.', $login, 401);
        return;
    }

    if (password_needs_rehash((string)$user['password_hash'], PASSWORD_DEFAULT)) {
        $all = ad_users($config);
        foreach ($all as $i => $row) {
            if ((string)$row['id'] === (string)$user['id']) {
                $all[$i]['password_hash'] = password_hash($password, PASSWORD_DEFAULT);
                $all[$i]['updated_at'] = date('c');
                $user = $all[$i];
                break;
            }
        }
        try {
            ad_users_save($config, $all);
        } catch (AdError $e) {
            // не критично: войти можно и со старым хешем
        }
    }

    ad_throttle_clear($config, $login);
    ad_login_session_start($user);
    ad_redirect('index.php');
}

function ad_handle_logout(array $config): void
{
    if (ad_check_csrf()) {
        ad_session_clear();
        if (session_status() === PHP_SESSION_ACTIVE) {
            $params = session_get_cookie_params();
            setcookie(
                session_name(),
                '',
                time() - 3600,
                isset($params['path']) ? $params['path'] : '/',
                isset($params['domain']) ? $params['domain'] : '',
                !empty($params['secure']),
                true
            );
            session_destroy();
        }
    }
    ad_redirect('index.php');
}

/* ==========================================================================
   JSON API
   ========================================================================== */

function ad_handle_api(array $config, string $action, string $method): void
{
    $user = ad_current_user($config);
    if (!$user) {
        ad_json_out(array('ok' => false, 'error' => 'auth', 'message' => 'Сессия истекла. Войдите снова.'), 401);
    }

    if ($method === 'GET' && $action === 'meta') {
        ad_json_out(array(
            'ok' => true,
            'backups' => ad_list_backups($config),
            'photoBackups' => ad_list_photo_backups($config),
            'history' => ad_history($config),
        ));
    }

    if ($method === 'GET' && $action === 'users') {
        if ($user['role'] !== 'admin') {
            ad_json_out(array('ok' => false, 'error' => 'forbidden', 'message' => 'Недостаточно прав.'), 403);
        }
        ad_json_out(array('ok' => true, 'users' => array_map('ad_public_user', ad_users($config))));
    }

    if ($method !== 'POST') {
        ad_json_out(array('ok' => false, 'error' => 'method', 'message' => 'Метод не поддерживается.'), 405);
    }
    if (!ad_check_csrf()) {
        ad_json_out(array('ok' => false, 'error' => 'csrf', 'message' => 'Сессия устарела. Обновите страницу и повторите действие.'), 403);
    }

    if ($action === 'photo_upload') {
        ad_api_photo_upload($config, $user);
        return;
    }

    $body = file_get_contents('php://input');
    if ($body === false) {
        $body = '';
    }
    if (strlen($body) > AD_MAX_BODY) {
        ad_json_out(array('ok' => false, 'error' => 'too_big', 'message' => 'Слишком большой запрос.'), 413);
    }
    $req = $body === '' ? array() : json_decode($body, true);
    if (!is_array($req)) {
        ad_json_out(array('ok' => false, 'error' => 'bad_json', 'message' => 'Некорректный запрос.'), 400);
    }

    switch ($action) {
        case 'save':
            ad_api_save($config, $user, $req);
            return;
        case 'restore':
            ad_api_restore($config, $user, $req);
            return;
        case 'photo_update':
            ad_api_photo_update($config, $user, $req);
            return;
        case 'photo_move':
            ad_api_photo_move($config, $user, $req);
            return;
        case 'photo_delete':
            ad_api_photo_delete($config, $user, $req);
            return;
        case 'photo_restore':
            ad_api_photo_restore($config, $user, $req);
            return;
        case 'change_password':
            ad_api_change_password($config, $user, $req);
            return;
        case 'user_add':
            ad_api_user_add($config, $user, $req);
            return;
        case 'user_update':
            ad_api_user_update($config, $user, $req);
            return;
        case 'user_delete':
            ad_api_user_delete($config, $user, $req);
            return;
    }
    ad_json_out(array('ok' => false, 'error' => 'unknown', 'message' => 'Неизвестное действие.'), 404);
}

function ad_conflict_message(AdConflict $e): string
{
    $when = $e->mtime > 0 ? ' (' . date('d.m.Y H:i', $e->mtime) . ')' : '';
    return 'Файл цен уже изменился' . $when . '. Обновите страницу, чтобы загрузить свежие данные, и внесите правки заново.';
}

function ad_api_save(array $config, array $user, array $req): void
{
    $baseHash = isset($req['baseHash']) && is_string($req['baseHash']) ? $req['baseHash'] : '';
    $errors = array();
    $data = ad_validate_prices(isset($req['data']) ? $req['data'] : null, $config, $errors);
    if ($data === null || $errors) {
        ad_json_out(array(
            'ok' => false,
            'error' => 'validation',
            'errors' => $errors ? $errors : array('Проверьте заполнение полей.'),
            'message' => 'Проверьте заполнение полей.',
        ), 422);
    }
    try {
        $res = ad_write_prices($config, $user, $data, $baseHash, 'save');
    } catch (AdConflict $e) {
        ad_json_out(array(
            'ok' => false,
            'error' => 'conflict',
            'message' => ad_conflict_message($e),
            'hash' => $e->currentHash,
        ), 409);
    } catch (AdError $e) {
        ad_json_out(array('ok' => false, 'error' => 'write', 'message' => $e->getMessage()), 500);
    }
    ad_json_out(array(
        'ok' => true,
        'hash' => $res['hash'],
        'data' => $data,
        'savedAt' => date('c'),
    ));
}

function ad_api_restore(array $config, array $user, array $req): void
{
    $file = isset($req['file']) && is_string($req['file']) ? $req['file'] : '';
    $baseHash = isset($req['baseHash']) && is_string($req['baseHash']) ? $req['baseHash'] : '';
    if (!preg_match('/^prices-[A-Za-z0-9._-]+\.json$/', $file)) {
        ad_json_out(array('ok' => false, 'error' => 'validation', 'message' => 'Некорректное имя резервной копии.'), 422);
    }
    $path = ad_backups_dir($config) . '/' . $file;
    if (!is_file($path)) {
        ad_json_out(array('ok' => false, 'error' => 'not_found', 'message' => 'Резервная копия не найдена.'), 404);
    }
    $raw = @file_get_contents($path);
    if ($raw === false) {
        ad_json_out(array('ok' => false, 'error' => 'read', 'message' => 'Не удалось прочитать резервную копию.'), 500);
    }
    $decoded = json_decode($raw, true);
    $errors = array();
    $data = ad_validate_prices($decoded, $config, $errors);
    if ($data === null || $errors) {
        ad_json_out(array(
            'ok' => false,
            'error' => 'validation',
            'message' => 'Резервная копия не проходит проверку и не может быть восстановлена.',
            'errors' => $errors,
        ), 422);
    }
    try {
        $res = ad_write_prices(
            $config,
            $user,
            $data,
            $baseHash,
            'restore',
            'Версия от ' . date('d.m.Y H:i', (int)@filemtime($path)) . ' (' . $file . ')'
        );
    } catch (AdConflict $e) {
        ad_json_out(array(
            'ok' => false,
            'error' => 'conflict',
            'message' => ad_conflict_message($e),
            'hash' => $e->currentHash,
        ), 409);
    } catch (AdError $e) {
        ad_json_out(array('ok' => false, 'error' => 'write', 'message' => $e->getMessage()), 500);
    }
    ad_json_out(array(
        'ok' => true,
        'hash' => $res['hash'],
        'data' => $data,
        'savedAt' => date('c'),
    ));
}

function ad_photo_conflict_message(AdConflict $e): string
{
    $when = $e->mtime > 0 ? ' (' . date('d.m.Y H:i', $e->mtime) . ')' : '';
    return 'Файл фото уже изменился' . $when . '. Обновите страницу, чтобы загрузить свежие данные, и повторите действие.';
}

function ad_photo_excerpt(string $text): string
{
    $text = ad_clean_text($text);
    if (ad_text_len($text) > 48) {
        if (preg_match_all('/./us', $text, $m) && !empty($m[0])) {
            $chars = array_slice($m[0], 0, 48);
            $text = rtrim((string)preg_replace('/\s+\S*$/u', '', implode('', $chars))) . '…';
        }
    }
    return $text;
}

function ad_photo_find_index(array $items, string $id): int
{
    foreach ($items as $i => $it) {
        if (isset($it['id']) && (string)$it['id'] === $id) {
            return (int)$i;
        }
    }
    return -1;
}

function ad_api_photo_upload(array $config, array $user): void
{
    $baseHash = isset($_POST['baseHash']) ? (string)$_POST['baseHash'] : '';
    $mode = isset($_POST['mode']) && $_POST['mode'] === 'replace' ? 'replace' : 'add';
    $id = isset($_POST['id']) ? (string)$_POST['id'] : '';
    $alt = ad_clean_text(isset($_POST['alt']) ? $_POST['alt'] : '');
    $wideRaw = isset($_POST['wide']) ? $_POST['wide'] : '0';
    $wide = !empty($wideRaw) && $wideRaw !== '0' && $wideRaw !== 'false';

    $errors = array();
    if ($alt === '') {
        $errors[] = 'Добавьте описание фото (alt) — оно нужно для доступности.';
    } elseif (ad_text_len($alt) > AD_PHOTO_MAX_ALT) {
        $errors[] = 'Описание длиннее ' . AD_PHOTO_MAX_ALT . ' символов.';
    }
    $fileErr = '';
    if (!isset($_FILES['file']) || !is_array($_FILES['file'])) {
        $fileErr = 'Выберите файл фото.';
    } else {
        $f = $_FILES['file'];
        $code = isset($f['error']) ? (int)$f['error'] : UPLOAD_ERR_NO_FILE;
        if ($code === UPLOAD_ERR_NO_FILE) {
            $fileErr = 'Выберите файл фото.';
        } elseif ($code === UPLOAD_ERR_INI_SIZE || $code === UPLOAD_ERR_FORM_SIZE) {
            $fileErr = 'Файл больше допустимого размера.';
        } elseif ($code !== UPLOAD_ERR_OK) {
            $fileErr = 'Не удалось загрузить файл (код ' . $code . '). Попробуйте ещё раз.';
        } elseif (empty($f['tmp_name']) || !is_uploaded_file((string)$f['tmp_name'])) {
            $fileErr = 'Некорректная загрузка файла.';
        }
    }
    if ($fileErr !== '') {
        $errors[] = $fileErr;
    }
    if ($errors) {
        ad_json_out(array('ok' => false, 'error' => 'validation', 'message' => implode(' ', $errors), 'errors' => $errors), 422);
    }

    try {
        $proc = ad_photo_process_upload($config, (string)$_FILES['file']['tmp_name'], $wide);
    } catch (AdError $e) {
        ad_json_out(array('ok' => false, 'error' => 'validation', 'message' => $e->getMessage(), 'errors' => array($e->getMessage())), 422);
    }
    $tmpOut = $proc['tmp'];

    try {
        $country = ad_photos_gallery_dir($config);
        if (!is_dir($country) || !is_writable($country)) {
            throw new AdError('Папка галереи недоступна для записи: ' . $country);
        }
        if ($mode === 'add') {
            $finalName = ad_new_photo_name($config);
            $rel = 'assets/img/gallery/' . $finalName;
            $dest = $country . '/' . $finalName;
            $res = ad_photos_transact(
                $config,
                $user,
                $baseHash,
                'photo_add',
                'Добавлено фото: ' . ad_photo_excerpt($alt),
                function (array &$data, array &$undo) use ($config, $tmpOut, $dest, $rel, $proc, $alt, $wide) {
                    if (count($data['items']) >= $config['max_photos']) {
                        throw new AdError('Достигнут лимит: ' . $config['max_photos'] . ' фото.');
                    }
                    if (!@rename($tmpOut, $dest)) {
                        throw new AdError('Не удалось сохранить файл фото в галерее.');
                    }
                    @chmod($dest, 0644);
                    $undo[] = function () use ($dest) {
                        if (is_file($dest)) {
                            @unlink($dest);
                        }
                    };
                    $data['items'][] = array(
                        'id' => ad_new_photo_id($data['items']),
                        'file' => $rel,
                        'width' => (int)$proc['width'],
                        'height' => (int)$proc['height'],
                        'alt' => $alt,
                        'wide' => $wide,
                    );
                }
            );
            $tmpOut = '';
        } else {
            $finalName = ad_new_photo_name($config);
            $rel = 'assets/img/gallery/' . $finalName;
            $dest = $country . '/' . $finalName;
            $res = ad_photos_transact(
                $config,
                $user,
                $baseHash,
                'photo_replace',
                'Замена фото: ' . ad_photo_excerpt($alt),
                function (array &$data, array &$undo) use ($config, $id, $tmpOut, $dest, $rel, $proc, $alt, $wide) {
                    $idx = ad_photo_find_index($data['items'], $id);
                    if ($idx < 0) {
                        throw new AdError('Фото не найдено — обновите страницу и повторите действие.');
                    }
                    $oldRel = isset($data['items'][$idx]['file']) ? (string)$data['items'][$idx]['file'] : '';
                    $oldName = ad_photo_name_from_rel($oldRel);
                    $oldAbs = $oldName !== null ? ad_photos_gallery_dir($config) . '/' . $oldName : '';
                    if ($oldName !== null && is_file($oldAbs)) {
                        $bk = ad_photo_move_to_backup($config, $oldAbs, $oldName);
                        $undo[] = function () use ($bk, $oldAbs) {
                            if (is_file($bk) && !is_file($oldAbs)) {
                                @rename($bk, $oldAbs);
                            }
                        };
                    }
                    if (!@rename($tmpOut, $dest)) {
                        throw new AdError('Не удалось сохранить файл фото в галерее.');
                    }
                    @chmod($dest, 0644);
                    $undo[] = function () use ($dest) {
                        if (is_file($dest)) {
                            @unlink($dest);
                        }
                    };
                    unset($data['items'][$idx]['preview']);
                    $data['items'][$idx]['file'] = $rel;
                    $data['items'][$idx]['width'] = (int)$proc['width'];
                    $data['items'][$idx]['height'] = (int)$proc['height'];
                    $data['items'][$idx]['alt'] = $alt;
                    $data['items'][$idx]['wide'] = $wide;
                }
            );
            $tmpOut = '';
        }
    } catch (AdConflict $e) {
        if ($tmpOut !== '' && is_file($tmpOut)) {
            @unlink($tmpOut);
        }
        ad_json_out(array(
            'ok' => false,
            'error' => 'conflict',
            'target' => 'photos',
            'message' => ad_photo_conflict_message($e),
            'hash' => $e->currentHash,
        ), 409);
    } catch (AdError $e) {
        if ($tmpOut !== '' && is_file($tmpOut)) {
            @unlink($tmpOut);
        }
        ad_json_out(array('ok' => false, 'error' => 'validation', 'message' => $e->getMessage(), 'errors' => array($e->getMessage())), 422);
    }
    ad_json_out(array(
        'ok' => true,
        'hash' => $res['hash'],
        'data' => $res['data'],
        'savedAt' => date('c'),
    ));
}

function ad_api_photo_update(array $config, array $user, array $req): void
{
    $baseHash = isset($req['baseHash']) && is_string($req['baseHash']) ? $req['baseHash'] : '';
    $id = isset($req['id']) && is_string($req['id']) ? $req['id'] : '';
    $hasAlt = array_key_exists('alt', $req);
    $hasWide = array_key_exists('wide', $req);
    if ($id === '' || (!$hasAlt && !$hasWide)) {
        ad_json_out(array('ok' => false, 'error' => 'validation', 'message' => 'Некорректный запрос.', 'errors' => array('Некорректный запрос.')), 422);
    }
    $alt = $hasAlt ? ad_clean_text($req['alt']) : '';
    $wide = $hasWide ? (!empty($req['wide']) && $req['wide'] !== '0' && $req['wide'] !== 'false') : false;
    try {
        $res = ad_photos_transact(
            $config,
            $user,
            $baseHash,
            'photo_update',
            'Изменено описание/формат фото',
            function (array &$data, array &$undo) use ($id, $hasAlt, $hasWide, $alt, $wide) {
                $idx = ad_photo_find_index($data['items'], $id);
                if ($idx < 0) {
                    throw new AdError('Фото не найдено — обновите страницу и повторите действие.');
                }
                if ($hasAlt) {
                    $data['items'][$idx]['alt'] = $alt;
                }
                if ($hasWide) {
                    $data['items'][$idx]['wide'] = $wide;
                }
            }
        );
    } catch (AdConflict $e) {
        ad_json_out(array('ok' => false, 'error' => 'conflict', 'target' => 'photos', 'message' => ad_photo_conflict_message($e), 'hash' => $e->currentHash), 409);
    } catch (AdError $e) {
        ad_json_out(array('ok' => false, 'error' => 'validation', 'message' => $e->getMessage(), 'errors' => array($e->getMessage())), 422);
    }
    ad_json_out(array('ok' => true, 'hash' => $res['hash'], 'data' => $res['data'], 'savedAt' => date('c')));
}

function ad_api_photo_move(array $config, array $user, array $req): void
{
    $baseHash = isset($req['baseHash']) && is_string($req['baseHash']) ? $req['baseHash'] : '';
    $id = isset($req['id']) && is_string($req['id']) ? $req['id'] : '';
    $dir = isset($req['dir']) ? (int)$req['dir'] : 0;
    if ($id === '' || ($dir !== -1 && $dir !== 1)) {
        ad_json_out(array('ok' => false, 'error' => 'validation', 'message' => 'Некорректный запрос перемещения.'), 422);
    }
    try {
        $res = ad_photos_transact(
            $config,
            $user,
            $baseHash,
            'photo_move',
            'Порядок фото',
            function (array &$data, array &$undo) use ($id, $dir) {
                $idx = ad_photo_find_index($data['items'], $id);
                $to = $idx + $dir;
                if ($idx < 0 || $to < 0 || $to >= count($data['items'])) {
                    throw new AdError('Фото уже на краю списка — обновите страницу.');
                }
                $tmp = $data['items'][$idx];
                $data['items'][$idx] = $data['items'][$to];
                $data['items'][$to] = $tmp;
            }
        );
    } catch (AdConflict $e) {
        ad_json_out(array('ok' => false, 'error' => 'conflict', 'target' => 'photos', 'message' => ad_photo_conflict_message($e), 'hash' => $e->currentHash), 409);
    } catch (AdError $e) {
        ad_json_out(array('ok' => false, 'error' => 'validation', 'message' => $e->getMessage(), 'errors' => array($e->getMessage())), 422);
    }
    ad_json_out(array('ok' => true, 'hash' => $res['hash'], 'data' => $res['data'], 'savedAt' => date('c')));
}

function ad_api_photo_delete(array $config, array $user, array $req): void
{
    $baseHash = isset($req['baseHash']) && is_string($req['baseHash']) ? $req['baseHash'] : '';
    $id = isset($req['id']) && is_string($req['id']) ? $req['id'] : '';
    if ($id === '') {
        ad_json_out(array('ok' => false, 'error' => 'validation', 'message' => 'Некорректный запрос.'), 422);
    }
    try {
        $res = ad_photos_transact(
            $config,
            $user,
            $baseHash,
            'photo_delete',
            'Удалено фото',
            function (array &$data, array &$undo) use ($config, $id) {
                if (count($data['items']) <= 1) {
                    throw new AdError('В галерее должно остаться хотя бы одно фото.');
                }
                $idx = ad_photo_find_index($data['items'], $id);
                if ($idx < 0) {
                    throw new AdError('Фото не найдено — обновите страницу и повторите действие.');
                }
                $oldRel = isset($data['items'][$idx]['file']) ? (string)$data['items'][$idx]['file'] : '';
                $oldName = ad_photo_name_from_rel($oldRel);
                if ($oldName !== null) {
                    $oldAbs = ad_photos_gallery_dir($config) . '/' . $oldName;
                    if (is_file($oldAbs)) {
                        $bk = ad_photo_move_to_backup($config, $oldAbs, $oldName);
                        $undo[] = function () use ($bk, $oldAbs) {
                            if (is_file($bk) && !is_file($oldAbs)) {
                                @rename($bk, $oldAbs);
                            }
                        };
                    }
                }
                array_splice($data['items'], $idx, 1);
            }
        );
    } catch (AdConflict $e) {
        ad_json_out(array('ok' => false, 'error' => 'conflict', 'target' => 'photos', 'message' => ad_photo_conflict_message($e), 'hash' => $e->currentHash), 409);
    } catch (AdError $e) {
        ad_json_out(array('ok' => false, 'error' => 'validation', 'message' => $e->getMessage(), 'errors' => array($e->getMessage())), 422);
    }
    ad_json_out(array('ok' => true, 'hash' => $res['hash'], 'data' => $res['data'], 'savedAt' => date('c')));
}

function ad_api_photo_restore(array $config, array $user, array $req): void
{
    $file = isset($req['file']) && is_string($req['file']) ? $req['file'] : '';
    $baseHash = isset($req['baseHash']) && is_string($req['baseHash']) ? $req['baseHash'] : '';
    if (!preg_match('/^photos-[A-Za-z0-9._-]+\.json$/', $file)) {
        ad_json_out(array('ok' => false, 'error' => 'validation', 'message' => 'Некорректное имя резервной копии.'), 422);
    }
    $path = ad_backups_dir($config) . '/' . $file;
    if (!is_file($path)) {
        ad_json_out(array('ok' => false, 'error' => 'not_found', 'message' => 'Резервная копия не найдена.'), 404);
    }
    $raw = @file_get_contents($path);
    if ($raw === false) {
        ad_json_out(array('ok' => false, 'error' => 'read', 'message' => 'Не удалось прочитать резервную копию.'), 500);
    }
    $decoded = json_decode($raw, true);
    $errors = array();
    $bkData = ad_validate_photos($decoded, $config, $errors, false);
    if ($bkData === null || $errors) {
        ad_json_out(array(
            'ok' => false,
            'error' => 'validation',
            'message' => 'Резервная копия не проходит проверку и не может быть восстановлена.',
            'errors' => $errors,
        ), 422);
    }
    try {
        $res = ad_photos_transact(
            $config,
            $user,
            $baseHash,
            'photo_restore',
            'Версия фото от ' . date('d.m.Y H:i', (int)@filemtime($path)) . ' (' . $file . ')',
            function (array &$data, array &$undo) use ($config, $bkData) {
                foreach ($bkData['items'] as $it) {
                    $name = ad_photo_name_from_rel((string)$it['file']);
                    if ($name === null) {
                        throw new AdError('В резервной копии некорректный путь к файлу фото.');
                    }
                    $abs = ad_photos_gallery_dir($config) . '/' . $name;
                    if (!is_file($abs)) {
                        $cands = @glob(ad_photos_backup_dir($config) . '/photo-*-' . $name);
                        if (!is_array($cands) || !$cands) {
                            throw new AdError('Не найден файл ' . $name . ' в резервных копиях фото.');
                        }
                        rsort($cands);
                        if (!@copy($cands[0], $abs)) {
                            throw new AdError('Не удалось восстановить файл ' . $name . '.');
                        }
                        @chmod($abs, 0644);
                        $undo[] = function () use ($abs) {
                            if (is_file($abs)) {
                                @unlink($abs);
                            }
                        };
                    }
                }
                $data = $bkData;
            }
        );
    } catch (AdConflict $e) {
        ad_json_out(array('ok' => false, 'error' => 'conflict', 'target' => 'photos', 'message' => ad_photo_conflict_message($e), 'hash' => $e->currentHash), 409);
    } catch (AdError $e) {
        ad_json_out(array('ok' => false, 'error' => 'validation', 'message' => $e->getMessage(), 'errors' => array($e->getMessage())), 422);
    }
    ad_json_out(array('ok' => true, 'hash' => $res['hash'], 'data' => $res['data'], 'savedAt' => date('c')));
}

function ad_api_change_password(array $config, array $user, array $req): void
{
    $current = (string)(isset($req['current']) ? $req['current'] : '');
    $password = (string)(isset($req['password']) ? $req['password'] : '');
    if (!password_verify($current, (string)$user['password_hash'])) {
        ad_json_out(array('ok' => false, 'error' => 'validation', 'message' => 'Текущий пароль указан неверно.'), 422);
    }
    $problem = ad_password_problem($password);
    if ($problem !== null) {
        ad_json_out(array('ok' => false, 'error' => 'validation', 'message' => $problem), 422);
    }
    if (password_verify($password, (string)$user['password_hash'])) {
        ad_json_out(array('ok' => false, 'error' => 'validation', 'message' => 'Новый пароль совпадает с текущим — придумайте другой.'), 422);
    }
    $all = ad_users($config);
    $found = false;
    foreach ($all as $i => $row) {
        if ((string)$row['id'] === (string)$user['id']) {
            $all[$i]['password_hash'] = password_hash($password, PASSWORD_DEFAULT);
            $all[$i]['updated_at'] = date('c');
            $found = true;
            break;
        }
    }
    if (!$found) {
        ad_json_out(array('ok' => false, 'error' => 'not_found', 'message' => 'Пользователь не найден.'), 404);
    }
    try {
        ad_users_save($config, $all);
    } catch (AdError $e) {
        ad_json_out(array('ok' => false, 'error' => 'write', 'message' => $e->getMessage()), 500);
    }
    ad_log($config, $user, 'password', 'Смена своего пароля');
    session_regenerate_id(true);
    ad_json_out(array('ok' => true, 'message' => 'Пароль изменён.'));
}

function ad_api_user_add(array $config, array $user, array $req): void
{
    if ($user['role'] !== 'admin') {
        ad_json_out(array('ok' => false, 'error' => 'forbidden', 'message' => 'Добавлять пользователей может только администратор.'), 403);
    }
    $name = ad_clean_text(isset($req['name']) ? $req['name'] : '');
    $login = trim((string)(isset($req['login']) ? $req['login'] : ''));
    $role = isset($req['role']) && $req['role'] === 'admin' ? 'admin' : 'editor';
    $password = (string)(isset($req['password']) ? $req['password'] : '');
    $errors = array();
    if ($name === '' || ad_text_len($name) > 60) {
        $errors[] = 'Укажите имя (до 60 символов).';
    }
    if (!ad_valid_login($login)) {
        $errors[] = 'Логин: 3–32 символа, латиница, цифры, точка, дефис или подчёркивание.';
    }
    $problem = ad_password_problem($password);
    if ($problem !== null) {
        $errors[] = $problem;
    }
    $all = ad_users($config);
    foreach ($all as $row) {
        if (strcasecmp((string)$row['login'], $login) === 0) {
            $errors[] = 'Такой логин уже занят.';
            break;
        }
    }
    if ($errors) {
        ad_json_out(array('ok' => false, 'error' => 'validation', 'message' => implode(' ', $errors), 'errors' => $errors), 422);
    }
    $now = date('c');
    $new = array(
        'id' => 'u_' . bin2hex(random_bytes(6)),
        'login' => $login,
        'name' => $name,
        'role' => $role,
        'password_hash' => password_hash($password, PASSWORD_DEFAULT),
        'created_at' => $now,
        'updated_at' => $now,
    );
    $all[] = $new;
    try {
        ad_users_save($config, $all);
    } catch (AdError $e) {
        ad_json_out(array('ok' => false, 'error' => 'write', 'message' => $e->getMessage()), 500);
    }
    ad_log($config, $user, 'user_add', 'Добавлен пользователь «' . $login . '» (' . ($role === 'admin' ? 'администратор' : 'редактор') . ')');
    ad_json_out(array('ok' => true, 'users' => array_map('ad_public_user', ad_users($config))));
}

function ad_api_user_update(array $config, array $user, array $req): void
{
    if ($user['role'] !== 'admin') {
        ad_json_out(array('ok' => false, 'error' => 'forbidden', 'message' => 'Изменять пользователей может только администратор.'), 403);
    }
    $id = (string)(isset($req['id']) ? $req['id'] : '');
    $all = ad_users($config);
    $idx = -1;
    foreach ($all as $i => $row) {
        if ((string)$row['id'] === $id) {
            $idx = $i;
            break;
        }
    }
    if ($idx < 0) {
        ad_json_out(array('ok' => false, 'error' => 'not_found', 'message' => 'Пользователь не найден.'), 404);
    }

    $changes = array();
    $target = $all[$idx];

    if (array_key_exists('name', $req)) {
        $name = ad_clean_text($req['name']);
        if ($name === '' || ad_text_len($name) > 60) {
            ad_json_out(array('ok' => false, 'error' => 'validation', 'message' => 'Укажите имя (до 60 символов).'), 422);
        }
        if ($name !== (string)$target['name']) {
            $target['name'] = $name;
            $changes[] = 'имя';
        }
    }

    if (array_key_exists('role', $req)) {
        $role = $req['role'] === 'admin' ? 'admin' : ($req['role'] === 'editor' ? 'editor' : '');
        if ($role === '') {
            ad_json_out(array('ok' => false, 'error' => 'validation', 'message' => 'Некорректная роль.'), 422);
        }
        if ($role !== (string)$target['role']) {
            if ($target['role'] === 'admin' && $role !== 'admin') {
                $admins = 0;
                foreach ($all as $row) {
                    if ($row['role'] === 'admin') {
                        $admins++;
                    }
                }
                if ($admins <= 1) {
                    ad_json_out(array('ok' => false, 'error' => 'validation', 'message' => 'Нельзя снять права администратора у последнего администратора.'), 422);
                }
            }
            $target['role'] = $role;
            $changes[] = 'роль → ' . ($role === 'admin' ? 'администратор' : 'редактор');
        }
    }

    if (array_key_exists('password', $req) && (string)$req['password'] !== '') {
        $password = (string)$req['password'];
        $problem = ad_password_problem($password);
        if ($problem !== null) {
            ad_json_out(array('ok' => false, 'error' => 'validation', 'message' => $problem), 422);
        }
        $target['password_hash'] = password_hash($password, PASSWORD_DEFAULT);
        $changes[] = 'новый пароль';
    }

    if (!$changes) {
        ad_json_out(array('ok' => true, 'users' => array_map('ad_public_user', ad_users($config))));
    }

    $target['updated_at'] = date('c');
    $all[$idx] = $target;
    try {
        ad_users_save($config, $all);
    } catch (AdError $e) {
        ad_json_out(array('ok' => false, 'error' => 'write', 'message' => $e->getMessage()), 500);
    }
    ad_log($config, $user, 'user_update', 'Пользователь «' . $target['login'] . '»: ' . implode(', ', $changes));
    ad_json_out(array('ok' => true, 'users' => array_map('ad_public_user', ad_users($config))));
}

function ad_api_user_delete(array $config, array $user, array $req): void
{
    if ($user['role'] !== 'admin') {
        ad_json_out(array('ok' => false, 'error' => 'forbidden', 'message' => 'Удалять пользователей может только администратор.'), 403);
    }
    $id = (string)(isset($req['id']) ? $req['id'] : '');
    if ($id === (string)$user['id']) {
        ad_json_out(array('ok' => false, 'error' => 'validation', 'message' => 'Нельзя удалить собственную учётную запись.'), 422);
    }
    $all = ad_users($config);
    $left = array();
    $removed = null;
    $admins = 0;
    foreach ($all as $row) {
        if ($row['role'] === 'admin') {
            $admins++;
        }
    }
    foreach ($all as $row) {
        if ((string)$row['id'] === $id) {
            $removed = $row;
            continue;
        }
        $left[] = $row;
    }
    if (!$removed) {
        ad_json_out(array('ok' => false, 'error' => 'not_found', 'message' => 'Пользователь не найден.'), 404);
    }
    if ($removed['role'] === 'admin' && $admins <= 1) {
        ad_json_out(array('ok' => false, 'error' => 'validation', 'message' => 'Нельзя удалить последнего администратора.'), 422);
    }
    try {
        ad_users_save($config, $left);
    } catch (AdError $e) {
        ad_json_out(array('ok' => false, 'error' => 'write', 'message' => $e->getMessage()), 500);
    }
    ad_log($config, $user, 'user_delete', 'Удалён пользователь «' . $removed['login'] . '»');
    ad_json_out(array('ok' => true, 'users' => array_map('ad_public_user', ad_users($config))));
}

/* ==========================================================================
   Страницы
   ========================================================================== */

function ad_role_label(string $role): string
{
    return $role === 'admin' ? 'администратор' : 'редактор';
}

function ad_render_login(array $config, ?string $error = null, string $login = '', int $code = 200): void
{
    http_response_code($code);
    ad_page_head('Вход в админку', 'auth-body');
    ?>
<main class="auth-wrap">
  <section class="auth-card">
    <div class="brand">Лазертаг-клуб «Адреналин»</div>
    <p class="auth-kicker">Админка · Цены и Фото</p>
    <h1 class="auth-title">Вход</h1>
    <?php if ($error !== null && $error !== ''): ?>
      <div class="alert alert--error" role="alert"><?= ad_e($error) ?></div>
    <?php endif; ?>
    <form method="post" action="index.php" class="auth-form">
      <input type="hidden" name="form" value="login">
      <?= ad_csrf_field() ?>
      <label class="field">
        <span class="field__label">Логин</span>
        <input class="input" type="text" name="login" value="<?= ad_e($login) ?>" autocomplete="username" autocapitalize="none" spellcheck="false" required autofocus>
      </label>
      <label class="field">
        <span class="field__label">Пароль</span>
        <input class="input" type="password" name="password" autocomplete="current-password" required>
      </label>
      <button class="btn btn--primary btn--block" type="submit">Войти</button>
    </form>
    <p class="auth-note">Доступ только для сотрудников клуба. Если забыли пароль — попросите администратора сбросить его.</p>
  </section>
</main>
    <?php
    ad_page_foot();
    exit;
}

function ad_render_setup(array $config, array $errors = array(), string $name = '', string $login = '', int $code = 200): void
{
    http_response_code($code);
    ad_page_head('Первичная настройка админки', 'auth-body');
    ?>
<main class="auth-wrap">
  <section class="auth-card auth-card--wide">
    <div class="brand">Лазертаг-клуб «Адреналин»</div>
    <p class="auth-kicker">Админка · Цены и Фото</p>
    <h1 class="auth-title">Первый запуск</h1>
    <p class="auth-text">Создайте учётную запись администратора. Потом в разделе «Пользователи» вы сможете добавить Юлию и других сотрудников.</p>
    <?php foreach ($errors as $err): ?>
      <div class="alert alert--error" role="alert"><?= ad_e($err) ?></div>
    <?php endforeach; ?>
    <form method="post" action="index.php" class="auth-form">
      <input type="hidden" name="form" value="setup">
      <?= ad_csrf_field() ?>
      <label class="field">
        <span class="field__label">Имя</span>
        <input class="input" type="text" name="name" value="<?= ad_e($name) ?>" maxlength="60" placeholder="Например, Александр" autocomplete="name" required autofocus>
      </label>
      <label class="field">
        <span class="field__label">Логин</span>
        <input class="input" type="text" name="login" value="<?= ad_e($login) ?>" maxlength="32" placeholder="admin" autocomplete="username" autocapitalize="none" spellcheck="false" required>
        <span class="field__hint">Латиница, цифры, точка, дефис или подчёркивание — от 3 до 32 символов.</span>
      </label>
      <label class="field">
        <span class="field__label">Пароль</span>
        <input class="input" type="password" name="password" autocomplete="new-password" minlength="<?= AD_PASSWORD_MIN ?>" required>
        <span class="field__hint">Не короче <?= AD_PASSWORD_MIN ?> символов. Не используйте простые пароли вроде «12345678».</span>
      </label>
      <label class="field">
        <span class="field__label">Пароль ещё раз</span>
        <input class="input" type="password" name="password2" autocomplete="new-password" minlength="<?= AD_PASSWORD_MIN ?>" required>
      </label>
      <button class="btn btn--primary btn--block" type="submit">Создать администратора и войти</button>
    </form>
  </section>
</main>
    <?php
    ad_page_foot();
    exit;
}

function ad_render_app(array $config, array $user): void
{
    $info = ad_read_prices($config);
    $photoInfo = ad_read_photos($config);
    $isAdmin = $user['role'] === 'admin';
    $state = array(
        'csrf' => ad_csrf(),
        'user' => ad_public_user($user),
        'doc' => $info['data'],
        'hash' => $info['hash'],
        'problem' => $info['error'],
        'mtime' => $info['mtime'] > 0 ? date('c', $info['mtime']) : '',
        'backups' => ad_list_backups($config),
        'photoDoc' => $photoInfo['data'],
        'photoHash' => $photoInfo['hash'],
        'photoProblem' => $photoInfo['error'],
        'photoMtime' => $photoInfo['mtime'] > 0 ? date('c', $photoInfo['mtime']) : '',
        'photoBackups' => ad_list_photo_backups($config),
        'history' => ad_history($config),
        'users' => $isAdmin ? array_map('ad_public_user', ad_users($config)) : array(),
        'limits' => array(
            'cards' => $config['max_cards'],
            'features' => $config['max_features'],
            'photos' => $config['max_photos'],
            'photoMaxBytes' => $config['photo_max_bytes'],
            'photoMaxAlt' => AD_PHOTO_MAX_ALT,
        ),
        'siteUrl' => $config['site_url'] . $config['site_anchor'],
        'siteRoot' => $config['site_url'],
        'emptyDoc' => ad_empty_document(),
    );
    $jsonFlags = JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES;

    ad_page_head('Админка · Цены и Фото — Адреналин', 'app-body');
    ?>
<header class="topbar">
  <div class="topbar__inner">
    <div class="topbar__brand">
      <span class="brand-dot" aria-hidden="true"></span>
      <div>
        <div class="topbar__title">Адреналин · Админка</div>
        <div class="topbar__sub">Блоки «Цены» и «Фото»</div>
      </div>
    </div>
    <div class="topbar__actions">
      <span class="who"><?= ad_e($user['name']) ?> <span class="who__role"><?= ad_e(ad_role_label((string)$user['role'])) ?></span></span>
      <a class="btn btn--ghost btn--sm" href="<?= ad_e($state['siteUrl']) ?>" target="_blank" rel="noopener">Открыть сайт ↗</a>
      <button class="btn btn--ghost btn--sm" type="button" data-open-password>Пароль</button>
      <form method="post" action="index.php" class="logout-form">
        <input type="hidden" name="form" value="logout">
        <?= ad_csrf_field() ?>
        <button class="btn btn--ghost btn--sm" type="submit">Выйти</button>
      </form>
    </div>
  </div>
</header>

<nav class="tabs" aria-label="Разделы админки">
  <div class="tabs__inner" role="tablist">
    <button class="tab is-active" type="button" role="tab" id="tabbtn-prices" aria-controls="tab-prices" aria-selected="true" data-tab="prices">Цены</button>
    <button class="tab" type="button" role="tab" id="tabbtn-photos" aria-controls="tab-photos" aria-selected="false" data-tab="photos">Фото</button>
    <button class="tab" type="button" role="tab" id="tabbtn-backups" aria-controls="tab-backups" aria-selected="false" data-tab="backups">Бэкапы</button>
    <?php if ($isAdmin): ?>
    <button class="tab" type="button" role="tab" id="tabbtn-users" aria-controls="tab-users" aria-selected="false" data-tab="users">Пользователи</button>
    <?php endif; ?>
    <button class="tab" type="button" role="tab" id="tabbtn-help" aria-controls="tab-help" aria-selected="false" data-tab="help">Помощь</button>
  </div>
</nav>

<main class="wrap">
  <section class="tabpane" id="tab-prices" role="tabpanel" aria-labelledby="tabbtn-prices">
    <div id="problem-slot"></div>
    <div class="editor-top">
      <p class="editor-hint">Меняйте цены, скидки, пункты и порядок карточек. После нажатия «Сохранить» сайт сразу покажет новые данные.</p>
      <label class="field field--currency">
        <span class="field__label">Валюта</span>
        <input class="input" id="currency" type="text" maxlength="8" autocomplete="off" value="<?= ad_e(is_array($info['data']) && isset($info['data']['currency']) ? $info['data']['currency'] : '₽') ?>">
      </label>
    </div>
    <div id="cards" class="cards"></div>
    <div class="cards-foot">
      <button class="btn btn--soft" type="button" id="add-card">+ Добавить карточку</button>
      <span class="cards-foot__note" id="cards-limit"></span>
    </div>
  </section>

  <section class="tabpane" id="tab-photos" role="tabpanel" aria-labelledby="tabbtn-photos" hidden>
    <div id="photos-problem-slot"></div>
    <div class="editor-top photo-editor">
      <p class="editor-hint">Загружайте фото, меняйте порядок, описание и формат плитки. Изменения сохраняются сразу — обновите страницу сайта и проверьте галерею.</p>
      <button class="btn btn--soft" type="button" id="add-photo">+ Добавить фото</button>
    </div>
    <div id="photos-list" class="photos-grid"></div>
    <div class="photos-foot photo-editor">
      <span class="cards-foot__note" id="photos-count"></span>
    </div>
  </section>

  <section class="tabpane" id="tab-backups" role="tabpanel" aria-labelledby="tabbtn-backups" hidden>
    <div class="pane-head">
      <h2 class="pane-title">Резервные копии цен</h2>
      <p class="pane-text">Перед каждым сохранением админка сама копирует предыдущую версию цен. Если что-то пошло не так — верните нужную версию кнопкой «Вернуть».</p>
    </div>
    <div id="backups-list" class="list"></div>

    <div class="pane-head pane-head--spaced">
      <h2 class="pane-title">Резервные копии фото</h2>
      <p class="pane-text">Перед каждым изменением галереи админка копирует и файл фото, и изображение. Верните нужную версию кнопкой «Вернуть» — файлы восстановятся из резервных копий.</p>
    </div>
    <div id="photo-backups-list" class="list"></div>

    <div class="pane-head pane-head--spaced">
      <h2 class="pane-title">Журнал изменений</h2>
      <p class="pane-text">Последние 40 событий: кто и когда сохранял цены и фото, менял пользователей или пароли.</p>
    </div>
    <div id="history-list" class="list"></div>
  </section>

  <?php if ($isAdmin): ?>
  <section class="tabpane" id="tab-users" role="tabpanel" aria-labelledby="tabbtn-users" hidden>
    <div class="pane-head">
      <h2 class="pane-title">Пользователи админки</h2>
      <p class="pane-text">Администратор может всё; редактор — менять цены и фото, возвращать версии и смотреть журнал. Пароли хранятся только в виде хешей.</p>
    </div>
    <div id="users-list" class="list"></div>

    <div class="panel">
      <h3 class="panel__title">Добавить пользователя</h3>
      <form id="user-add-form" class="user-add" novalidate>
        <label class="field">
          <span class="field__label">Имя</span>
          <input class="input" type="text" name="name" maxlength="60" placeholder="Например, Юлия" autocomplete="off" required>
        </label>
        <label class="field">
          <span class="field__label">Логин</span>
          <input class="input" type="text" name="login" maxlength="32" placeholder="yulia" autocomplete="off" autocapitalize="none" spellcheck="false" required>
        </label>
        <label class="field">
          <span class="field__label">Роль</span>
          <select class="input" name="role">
            <option value="editor">Редактор</option>
            <option value="admin">Администратор</option>
          </select>
        </label>
        <label class="field">
          <span class="field__label">Пароль</span>
          <input class="input" type="password" name="password" minlength="<?= AD_PASSWORD_MIN ?>" placeholder="Минимум 8 символов" autocomplete="new-password" required>
        </label>
        <button class="btn btn--primary" type="submit">Добавить</button>
      </form>
    </div>
  </section>
  <?php endif; ?>

  <section class="tabpane" id="tab-help" role="tabpanel" aria-labelledby="tabbtn-help" hidden>
    <article class="help">
      <h2 class="pane-title">Коротко о работе с ценами</h2>
      <ol class="help__steps">
        <li>Откройте вкладку <strong>«Цены»</strong>. Каждая карточка на сайте — это один блок в админке.</li>
        <li>Измените нужные поля: цену, скидку, название, пункты списка. Итоговая цена со скидкой считается сама и сразу показывается в подсказке под полем скидки.</li>
        <li>Пункты «В стоимость входит» можно менять, добавлять, удалять и переставлять стрелками ↑ ↓.</li>
        <li>Карточки тоже можно переставлять и добавлять новые (до 12 штук). Для каждой карточки выбирается цвет: жёлтый, тёмно-синий или голубой.</li>
        <li>Нажмите <strong>«Сохранить»</strong> внизу. Появится сообщение «Сохранено» — обновите страницу сайта и проверьте результат.</li>
        <li>Если ошиблись — откройте вкладку <strong>«Бэкапы»</strong> и нажмите «Вернуть» у нужной версии. Перед возвратом текущие цены тоже сохраняются в бэкап, а кто и когда сохранял цены — видно в журнале ниже.</li>
      </ol>

      <h3 class="help__sub">Что означают поля</h3>
      <dl class="help__dl">
        <dt>Название</dt><dd>Заголовок карточки: «На площадке», «Выезд», «Сборная игра».</dd>
        <dt>Условие</dt><dd>Маленькая плашка рядом с названием: «от 8 человек», «на площадке».</dd>
        <dt>Цена</dt><dd>Цена за одного участника до скидки, целое число рублей.</dd>
        <dt>Единица</dt><dd>Подпись под ценой: «с игрока» или «с человека».</dd>
        <dt>Скидка, %</dt><dd>0 — скидки нет. Если указать, например, 15, на сайте появится зелёный бейдж «Скидка 15%…», перечёркнутая старая цена и новая цена за вычетом 15%.</dd>
        <dt>Подпись скидки</dt><dd>Текст после процента: «до конца марта». Можно оставить пустым.</dd>
        <dt>Цвет карточки</dt><dd>Жёлтая, тёмно-синяя или голубая — как в блоке «Форматы».</dd>
        <dt>В стоимость входит</dt><dd>Список пунктов с галочками внутри карточки.</dd>
      </dl>

      <h2 class="pane-title help__part">Как работать с фото</h2>
      <ol class="help__steps">
        <li>Откройте вкладку <strong>«Фото»</strong>. Карточки идут в том же порядке, что и в блоке «Наши фото» на сайте.</li>
        <li><strong>«+ Добавить фото»</strong> — выберите файл JPG, PNG или WebP до <?= (int)round($config['photo_max_bytes'] / 1048576) ?> МБ, напишите описание и отметьте «Широкая плитка», если фото горизонтальное (займёт 2 колонки).</li>
        <li>Фото само сожмётся в WebP: вертикальное — 900×1200, широкое — 1200×900; лишнее обрежется по центру. Поверните фото заранее, если нужно.</li>
        <li>Стрелками ↑ ↓ меняйте порядок карточек. Описание и «Широкая плитка» сохраняются кнопкой <strong>«Сохранить изменения»</strong> в карточке.</li>
        <li><strong>«Заменить»</strong> — новое фото на месте старого, <strong>«Удалить»</strong> — убрать из галереи. Старые файлы сохраняются в резервных копиях.</li>
        <li>Ошиблись — откройте вкладку <strong>«Бэкапы»</strong>, раздел «Резервные копии фото», и нажмите «Вернуть». Одновременно можно хранить до <?= (int)$config['max_photos'] ?> фото.</li>
      </ol>

      <h3 class="help__sub">Если что-то пошло не так</h3>
      <ul class="help__list">
        <li><strong>«Файл цен уже изменился» / «Файл фото уже изменился»</strong> — кто-то сохранил изменения в другой вкладке или вы сами открыли админку в двух окнах. Нажмите «Обновить страницу» и повторите действие.</li>
        <li><strong>Фото не загрузилось</strong> — проверьте формат (JPG, PNG или WebP) и размер (до <?= (int)round($config['photo_max_bytes'] / 1048576) ?> МБ). Очень маленькие фото (меньше 200×200) не принимаются.</li>
        <li><strong>«Сессия истекла»</strong> — войдите заново (сессия живёт 4 часа без активности).</li>
        <li><strong>Нужно сменить пароль</strong> — кнопка «Пароль» вверху справа.</li>
        <li><strong>Ничего не помогает</strong> — напишите администратору; цены и фото в это время продолжают работать на сайте.</li>
      </ul>
    </article>
  </section>
</main>

<div class="savebar" id="savebar" hidden>
  <div class="savebar__inner">
    <div class="savebar__status" id="save-status" role="status" aria-live="polite">Изменений нет</div>
    <div class="savebar__actions">
      <button class="btn btn--ghost" type="button" id="revert-btn" disabled>Отменить правки</button>
      <button class="btn btn--primary" type="button" id="save-btn" disabled>Сохранить</button>
    </div>
  </div>
</div>

<dialog id="dlg" class="dlg" aria-labelledby="dlg-title">
  <div class="dlg__box">
    <h2 class="dlg__title" id="dlg-title"></h2>
    <div class="dlg__body" id="dlg-body"></div>
    <div class="dlg__actions" id="dlg-actions"></div>
  </div>
</dialog>

<div class="toasts" id="toasts" aria-live="polite" aria-atomic="false"></div>

<script>window.__ADMIN__ = <?= json_encode($state, $jsonFlags) ?>;</script>
    <?php
    echo '<script src="assets/admin.js?v=2" defer></script>' . "\n";
    echo '</body>' . "\n</html>\n";
}
