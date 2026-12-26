<?php
/**
 * Обработчик формы заявки лендинга «Таврические».
 *
 * Принимает POST (form-data), проверяет данные, пишет резервную копию в лог
 * и отправляет письмо на e-mail из config.php (или config.example.php).
 * Отвечает JSON: { ok: true } либо { ok: false, message, errors? }.
 *
 * Требования: PHP 7.4+, расширения mbstring, json (стандартные для хостингов).
 */

declare(strict_types=1);

date_default_timezone_set('Europe/Moscow');

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

/**
 * Отправляет JSON-ответ и завершает работу.
 */
function respond(int $status, array $payload): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    respond(405, ['ok' => false, 'message' => 'Метод не поддерживается.']);
}

$configPath = __DIR__ . '/config.php';
$config = is_file($configPath)
    ? require $configPath
    : require __DIR__ . '/config.example.php';

$topicLabels = [
    'price'   => 'Получить прайс-лист',
    'stm'     => 'Расчёт СТМ',
    'product' => 'Запрос цены на продукцию',
    'other'   => 'Другой вопрос',
];

$post = static function (string $key): string {
    $value = $_POST[$key] ?? '';
    if (is_array($value)) {
        return '';
    }
    return trim((string) $value);
};

// 1. Ловушка для ботов: поле «website» скрыто от людей.
//    Боту отвечаем «успехом», чтобы он не пытался отправлять снова.
if ($post('website') !== '') {
    respond(200, ['ok' => true]);
}

$name     = $post('name');
$phone    = $post('phone');
$company  = $post('company');
$city     = $post('city');
$topic    = $post('topic');
$product  = $post('product');
$comment  = $post('comment');
$consent  = $post('consent');

// 2. Каталог для логов и антиспама
$logsDir = __DIR__ . '/logs';
if (!is_dir($logsDir)) {
    @mkdir($logsDir, 0750, true);
}

// 3. Простой антиспам: не чаще одного раза в N секунд с одного IP
$ipRaw = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
$ip = filter_var($ipRaw, FILTER_VALIDATE_IP) ? $ipRaw : 'unknown';

$rateLimit = max(5, (int) ($config['rate_limit_seconds'] ?? 15));
$rateFile = $logsDir . '/rate_' . hash('sha256', $ip) . '.txt';
if (is_file($rateFile)) {
    $last = (int) @file_get_contents($rateFile);
    if ($last > 0 && (time() - $last) < $rateLimit) {
        $wait = $rateLimit - (time() - $last);
        respond(429, [
            'ok' => false,
            'message' => 'Слишком частая отправка. Подождите ' . $wait . ' сек. и попробуйте снова.',
        ]);
    }
}

// 4. Валидация
$errors = [];

if (mb_strlen($name) < 2 || mb_strlen($name) > 80) {
    $errors['name'] = 'Укажите имя (от 2 до 80 символов).';
}

$digits = (string) preg_replace('/\D+/', '', $phone);
if (strlen($digits) === 11 && $digits[0] === '8') {
    $digits = '7' . substr($digits, 1);
}
if (!preg_match('/^7\d{10}$/', $digits)) {
    $errors['phone'] = 'Укажите телефон в формате +7 (XXX) XXX-XX-XX.';
}

if (!isset($topicLabels[$topic])) {
    $errors['topic'] = 'Выберите тему обращения.';
}

if ($consent !== '1') {
    $errors['consent'] = 'Необходимо согласие на обработку персональных данных.';
}

if ($errors) {
    respond(422, [
        'ok' => false,
        'message' => 'Проверьте правильность заполнения формы.',
        'errors' => $errors,
    ]);
}

// 5. Очистка и ограничение длины полей
$clean = static function (string $value): string {
    $value = strip_tags($value);
    $value = preg_replace('/[\r\n\t]+/u', ' ', $value) ?? '';
    return trim($value);
};

$name    = $clean($name);
$company = mb_substr($clean($company), 0, 120);
$city    = mb_substr($clean($city), 0, 80);
$product = $topic === 'product' ? mb_substr($clean($product), 0, 80) : '';
$comment = trim(strip_tags($comment));
if (mb_strlen($comment) > 2000) {
    $comment = mb_substr($comment, 0, 2000) . '…';
}

$phoneFormatted = sprintf(
    '+7 (%s) %s-%s-%s',
    substr($digits, 1, 3),
    substr($digits, 4, 3),
    substr($digits, 7, 2),
    substr($digits, 9, 2)
);
$topicLabel = $topicLabels[$topic];

// 6. Текст письма
$lines = [
    'Новая заявка с сайта tavricheskie.ru',
    'Дата: ' . date('d.m.Y H:i:s'),
    'Тема: ' . $topicLabel . ($product !== '' ? ' — ' . $product : ''),
    'Имя: ' . $name,
    'Телефон: ' . $phoneFormatted,
    'Компания: ' . ($company !== '' ? $company : '—'),
    'Город: ' . ($city !== '' ? $city : '—'),
    'Комментарий: ' . ($comment !== '' ? $comment : '—'),
    'Согласие на обработку ПДн: да',
    'IP: ' . $ip,
    'User-Agent: ' . mb_substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 300),
];
$body = implode("\r\n", $lines);
$subject = ($config['subject_prefix'] ?? 'Заявка с сайта')
    . ': ' . $topicLabel
    . ($product !== '' ? ' — ' . $product : '');

// 7. Резервная копия в лог (пишется всегда, до отправки)
$logFile = (string) ($config['log_file'] ?? ($logsDir . '/leads.log'));
$logDir = dirname($logFile);
if (!is_dir($logDir)) {
    @mkdir($logDir, 0750, true);
}
$logEntry = '[' . date('Y-m-d H:i:s') . '] ' . str_replace(["\r", "\n"], ' | ', $body) . PHP_EOL;
@file_put_contents($logFile, $logEntry, FILE_APPEND | LOCK_EX);

// 8. Отправка письма
$sent = false;
$smtp = $config['smtp'] ?? [];
$autoload = __DIR__ . '/vendor/autoload.php';

if (!empty($smtp['enabled']) && is_file($autoload)) {
    require_once $autoload;

    $mail = new PHPMailer\PHPMailer\PHPMailer(true);
    try {
        $mail->isSMTP();
        $mail->Timeout = 20;
        $mail->CharSet = 'UTF-8';
        $mail->Host = (string) $smtp['host'];
        $mail->Port = (int) $smtp['port'];
        $mail->SMTPAuth = true;
        $mail->Username = (string) $smtp['user'];
        $mail->Password = (string) $smtp['pass'];

        $secure = strtolower((string) ($smtp['secure'] ?? ''));
        if ($secure === 'ssl') {
            $mail->SMTPSecure = PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_SMTPS;
        } elseif ($secure === 'tls') {
            $mail->SMTPSecure = PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_STARTTLS;
        }

        $mail->setFrom((string) $config['from'], (string) $config['from_name']);
        $mail->addAddress((string) $config['to']);
        $mail->Subject = $subject;
        $mail->Body = $body;
        $mail->send();
        $sent = true;
    } catch (Throwable $e) {
        error_log('[tavricheskie] PHPMailer: ' . $e->getMessage());
    }
}

// Фолбэк — стандартная mail() (работает, если на хостинге настроен sendmail/SMTP)
if (!$sent) {
    $encodedSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
    $headers = [
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: 8bit',
        'From: ' . mb_encode_mimeheader((string) $config['from_name'], 'UTF-8') . ' <' . $config['from'] . '>',
        'X-Mailer: PHP/' . phpversion(),
    ];
    $sent = @mail((string) $config['to'], $encodedSubject, $body, implode("\r\n", $headers));
}

// Отметка времени для антиспама
@file_put_contents($rateFile, (string) time(), LOCK_EX);

if (!$sent) {
    respond(500, [
        'ok' => false,
        'message' => 'Не удалось отправить заявку. Напишите нам, пожалуйста, на sales@tavricheskie.ru или попробуйте позже.',
    ]);
}

respond(200, ['ok' => true, 'message' => 'Заявка отправлена.']);
