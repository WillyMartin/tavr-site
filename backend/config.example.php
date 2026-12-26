<?php
/**
 * Настройки обработчика заявок.
 *
 * Скопируйте этот файл в config.php и укажите свои значения.
 * Файл config.php не должен попадать в репозиторий и отдаваться по сети
 * (закрыт правилами в backend/.htaccess).
 */
return [
    // Куда приходят заявки
    'to' => 'sales@tavricheskie.ru',

    // Адрес отправителя (ящик на вашем домене, например no-reply@tavricheskie.ru)
    'from' => 'no-reply@tavricheskie.ru',
    'from_name' => 'Сайт «Таврические»',
    'subject_prefix' => 'Заявка с сайта tavricheskie.ru',

    // Журнал заявок (резервная копия на случай проблем с почтой)
    'log_file' => __DIR__ . '/logs/leads.log',

    // Минимальный интервал между заявками с одного IP, секунд
    'rate_limit_seconds' => 15,

    // SMTP-отправка.
    // Включите enabled => true и установите PHPMailer (composer install в папке backend).
    // Если enabled => false или PHPMailer не установлен, используется стандартная функция mail().
    'smtp' => [
        'enabled' => false,
        'host' => 'smtp.example.ru',      // например, smtp.yandex.ru, smtp.mail.ru или SMTP хостинга
        'port' => 465,                    // 465 для ssl, 587 для tls
        'secure' => 'ssl',                // 'ssl' или 'tls'
        'user' => 'no-reply@tavricheskie.ru',
        'pass' => '',
    ],
];
