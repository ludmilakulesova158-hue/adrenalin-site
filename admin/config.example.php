<?php
/**
 * Пример конфигурации админки блока «Цены».
 *
 * На хостинге скопируйте этот файл в admin/config.php и при необходимости поправьте пути.
 * Файл admin/config.php в репозитории не хранится (см. .gitignore) — паролей в нём нет,
 * только пути и лимиты.
 *
 * Структура на Reg.ru (виртуальный хостинг):
 *   /home/ЛОГИН/www/ДОМЕН/public_html/            ← корень сайта
 *   /home/ЛОГИН/www/ДОМЕН/public_html/admin/       ← эта админка
 *   /home/ЛОГИН/www/ДОМЕН/public_html/data/prices.json ← файл цен (читает сайт)
 *   /home/ЛОГИН/www/ДОМЕН/adrenalin-admin-storage/ ← storage_dir (вне public_html)
 */
return array(
    // JSON, который читает сайт.
    // После переноса блока «Цены» в чистовик и на хостинг:
    'data_file' => __DIR__ . '/../data/prices.json',
    // Пока блок «Цены» живёт только в черновике (как сейчас в репозитории):
    // 'data_file' => __DIR__ . '/../draft/data/prices.json',

    // Папка для пользователей, резервных копий, журнала и блокировок.
    // ВАЖНО: не должна быть доступна из браузера. Рекомендуется папка НАД public_html
    // (как здесь: на уровень выше корня сайта). Если хостинг не даёт писать выше
    // public_html — укажите __DIR__ . '/storage': папка внутри admin/ автоматически
    // закрывается файлом .htaccess (Apache). Для Nginx-хостинга используйте только путь вне public_html.
    'storage_dir' => dirname(__DIR__, 2) . '/adrenalin-admin-storage',

    // Кнопка «Открыть сайт» в админке.
    // После переноса в корень домена:
    'site_url' => '../',
    'site_anchor' => '#prices',
    // Пока блок «Цены» живёт только в черновике:
    // 'site_url' => '../draft/', 'site_anchor' => '#prices',

    // Часовой пояс для времени в журнале и бэкапах.
    'timezone' => 'Europe/Moscow',

    // Сессия без активности истекает через N минут.
    'session_idle_minutes' => 240,

    // Лимиты содержимого блока.
    'max_cards' => 12,
    'max_features' => 30,

    // Блок «Наши фото». По умолчанию берутся файлы рядом с prices.json:
    // photos_file = папка prices.json + /photos.json,
    // photos_dir  = папка prices.json + /../assets/img/gallery.
    // При необходимости можно указать явно:
    // 'photos_file' => dirname(__DIR__) . '/data/photos.json',
    // 'photos_dir' => dirname(__DIR__) . '/assets/img/gallery',
    'max_photos' => 60,
    'photo_max_bytes' => 20 * 1024 * 1024,

    // Сколько последних резервных копий хранить.
    'backups_keep' => 30,

    // Защита от перебора пароля: после N неудачных попыток вход блокируется на M минут.
    'login_max_failures' => 5,
    'login_lock_minutes' => 10,
);
