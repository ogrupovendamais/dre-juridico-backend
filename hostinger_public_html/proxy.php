<?php
// Silencia erros no output para jamais quebrar respostas JSON
error_reporting(0);
@ini_set('display_errors', '0');
// Anti-cache headers para garantir que LiteSpeed / Hostinger Cache nunca sirva dados obsoletos
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Expires: 0');
/**
 * DRE Jurídico — Proxy Transparente Hostinger (PHP 8.x / LiteSpeed)
 * Permite que a hospedagem compartilhada da Hostinger se comunique com o Backend FastAPI,
 * com suporte completo a Single Sign-On (SSO) e Acesso Integrado de Administradores no Time Studio.
 */

// DRE JURÍDICO - BACKEND NATIVO 100% HOSTINGER (PHP 8.x + MySQL / SQLite)
// Sem dependência do Render ou serviços externos. Persistência segura em banco de dados.
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/lib/analytics.php';
require_once __DIR__ . '/handlers/governance.php';
require_once __DIR__ . '/handlers/auth.php';
require_once __DIR__ . '/handlers/timestudio.php';
require_once __DIR__ . '/handlers/productivity.php';
require_once __DIR__ . '/handlers/finance.php';

// Captura a rota solicitada e preserva query string
$endpoint = isset($_GET['endpoint']) ? $_GET['endpoint'] : '';
if (empty($endpoint) && !empty($_SERVER['REQUEST_URI'])) {
    $parsed_path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
    if (preg_match('#^/(?:api/)?(.*)$#', $parsed_path, $m_path)) {
        if (!empty($m_path[1]) && $m_path[1] !== 'proxy.php') {
            $endpoint = $m_path[1];
        }
    }
}
// Captura o método HTTP e corpo da requisição
$method = $_SERVER['REQUEST_METHOD'];
$body = file_get_contents('php://input');

// Helper universal para ler JSON do corpo da requisição com segurança
$get_request_json = function() use ($body) {
    $raw = !empty($body) ? $body : @file_get_contents('php://input');
    return !empty($raw) ? (json_decode($raw, true) ?: []) : [];
};

// Extrai token Bearer do cabeçalho Authorization
$incoming_headers = function_exists('getallheaders') ? getallheaders() : [];
$has_auth = false;
$auth_bearer_token = '';

foreach ($incoming_headers as $name => $value) {
    if (strtolower($name) === 'authorization') {
        $has_auth = true;
        if (stripos($value, 'Bearer ') === 0) {
            $auth_bearer_token = trim(substr($value, 7));
        }
    }
}

if (!$has_auth) {
    $env_auth = $_SERVER['HTTP_AUTHORIZATION'] ?? ($_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? null);
    if ($env_auth && stripos($env_auth, 'Bearer ') === 0) {
        $auth_bearer_token = trim(substr($env_auth, 7));
    }
}

// Normaliza o endpoint
$ep_clean = trim($endpoint, '/');
$response = '';
$http_code = 0;
$content_type = 'application/json; charset=utf-8';

// Inicializa conexão com banco (MySQL se configurado em db_config.php, ou SQLite protegido)
$current_sess = !empty($auth_bearer_token) ? dre_session_get($auth_bearer_token) : null;
$actor_name = $current_sess['name'] ?? ($current_sess['email'] ?? 'Sistema');

/**
 * Envia uma resposta JSON e encerra a requisicao.
 * Equivale exatamente a: http_response_code($status); header('Content-Type: application/json; charset=utf-8');
 * echo json_encode($data, $flags); exit;
 * $flags: padrao JSON_UNESCAPED_UNICODE (use 0 para preservar rotas legadas que nao usavam flags).
 */
function json_response($data, $status = 200, $flags = JSON_UNESCAPED_UNICODE) {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, $flags);
    exit;
}

// Helper centralizado para envio de e-mail transacional (Resend API -> SMTP -> PHP mail)
function dre_send_transactional_email($to_email, $subject_plain, $html_body, $reply_to = '') {
    $res = ['sent' => false, 'method' => 'none', 'error' => ''];
    if (!filter_var($to_email, FILTER_VALIDATE_EMAIL)) {
        $res['error'] = 'E-mail de destino inválido.';
        return $res;
    }
    $host = $_SERVER['HTTP_HOST'] ?? 'dre.grupovendamaistech.cloud';
    $domain_host = preg_replace('/:\d+$/', '', $host);
    $subject = '=?UTF-8?B?' . base64_encode($subject_plain) . '?=';
    $cfg_file = __DIR__ . '/db_config.php';
    $db_cfg = file_exists($cfg_file) ? (require $cfg_file) : [];
    $saved_mail_list = dre_collection_get_all('mail_settings');
    $saved_mail = is_array($saved_mail_list[0] ?? null) ? $saved_mail_list[0] : [];

    $resend_key = trim((string)($saved_mail['resend_api_key'] ?? ($db_cfg['resend_api_key'] ?? (getenv('DRE_RESEND_API_KEY') ?: ''))));
    $smtp = is_array($db_cfg['smtp'] ?? null) ? $db_cfg['smtp'] : [];
    $smtp_host = trim((string)($saved_mail['smtp_host'] ?? ($smtp['host'] ?? (getenv('DRE_SMTP_HOST') ?: ''))));
    $smtp_port = (int)($saved_mail['smtp_port'] ?? ($smtp['port'] ?? (getenv('DRE_SMTP_PORT') ?: 465)));
    $smtp_user = trim((string)($saved_mail['smtp_user'] ?? ($smtp['user'] ?? (getenv('DRE_SMTP_USER') ?: ''))));
    $smtp_pass = (string)(!empty($saved_mail['smtp_pass']) ? $saved_mail['smtp_pass'] : ($smtp['pass'] ?? (getenv('DRE_SMTP_PASS') ?: '')));
    if ($smtp_pass !== '' && (stripos($smtp_host, 'gmail') !== false || stripos($smtp_host, 'googlemail') !== false)) {
        $smtp_pass = preg_replace('/\s+/', '', $smtp_pass);
    }
    $smtp_from = trim((string)($saved_mail['from_email'] ?? ($smtp['from'] ?? (getenv('DRE_SMTP_FROM') ?: ($smtp_user ?: 'onboarding@resend.dev')))));
    $smtp_from_name = trim((string)($saved_mail['from_name'] ?? ($smtp['from_name'] ?? 'DRE Jurídico')));

    $has_smtp = ($smtp_host !== '' && $smtp_user !== '' && $smtp_pass !== '');

    if ($resend_key !== '' && function_exists('curl_init')) {
        $res['method'] = 'resend';
        $ch = curl_init('https://api.resend.com/emails');
        $from_header = $smtp_from_name . ' <' . ($smtp_from !== '' ? $smtp_from : 'onboarding@resend.dev') . '>';
        $payload = [
            'from' => $from_header,
            'to' => [$to_email],
            'subject' => $subject_plain,
            'html' => $html_body,
        ];
        if ($reply_to !== '') $payload['reply_to'] = $reply_to;
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $resend_key, 'Content-Type: application/json'],
            CURLOPT_POSTFIELDS => json_encode($payload, JSON_UNESCAPED_UNICODE)
        ]);
        $r_body = curl_exec($ch);
        $r_code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $r_err = curl_error($ch);
        curl_close($ch);
        if ($r_code >= 200 && $r_code < 300) {
            $res['sent'] = true;
            return $res;
        }
        $r_json = json_decode((string)$r_body, true);
        $resend_error = $r_json['message'] ?? ($r_err ?: "Resend HTTP {$r_code}");
        if (!$has_smtp) {
            $res['error'] = $resend_error;
            return $res;
        }
    }

    if ($has_smtp) {
        $res['method'] = 'smtp';
        $proto = ($smtp_port === 465) ? 'ssl://' : 'tcp://';
        $sock = @stream_socket_client($proto . $smtp_host . ':' . $smtp_port, $errno, $errstr, 8);
        if (!$sock) {
            $res['error'] = "Conexão SMTP falhou ({$errstr})";
            return $res;
        }
        stream_set_timeout($sock, 8);
        $read_smtp = function() use ($sock) {
            $resp = '';
            while (($line = fgets($sock, 512)) !== false) {
                $resp .= $line;
                if (isset($line[3]) && $line[3] === ' ') break;
            }
            return $resp;
        };
        $cmd_smtp = function($cmd) use ($sock, $read_smtp) {
            fwrite($sock, $cmd . "\r\n");
            return $read_smtp();
        };
        $read_smtp();
        $ehlo = $cmd_smtp('EHLO ' . ($domain_host ?: 'localhost'));
        if ($smtp_port === 587 && stripos($ehlo, 'STARTTLS') !== false) {
            $cmd_smtp('STARTTLS');
            @stream_socket_enable_crypto($sock, true, STREAM_CRYPTO_METHOD_TLS_CLIENT);
            $cmd_smtp('EHLO ' . ($domain_host ?: 'localhost'));
        }
        $cmd_smtp('AUTH LOGIN');
        $cmd_smtp(base64_encode($smtp_user));
        $auth_res = $cmd_smtp(base64_encode($smtp_pass));
        if (strpos($auth_res, '235') === 0) {
            $cmd_smtp('MAIL FROM:<' . $smtp_from . '>');
            $cmd_smtp('RCPT TO:<' . $to_email . '>');
            $data_res = $cmd_smtp('DATA');
            if (strpos($data_res, '354') === 0) {
                $msg_headers = implode("\r\n", [
                    'MIME-Version: 1.0',
                    'Content-Type: text/html; charset=UTF-8',
                    'From: =?UTF-8?B?' . base64_encode($smtp_from_name) . '?= <' . $smtp_from . '>',
                    'To: <' . $to_email . '>',
                    ($reply_to !== '' ? 'Reply-To: ' . $reply_to : 'Reply-To: ' . $smtp_from),
                    'Subject: ' . $subject,
                ]);
                $send_res = $cmd_smtp($msg_headers . "\r\n\r\n" . $html_body . "\r\n.");
                $res['sent'] = (strpos($send_res, '250') === 0);
                if (!$res['sent']) $res['error'] = trim($send_res);
            } else {
                $res['error'] = trim($data_res);
            }
        } else {
            $res['error'] = 'Falha na autenticação SMTP: ' . trim($auth_res);
        }
        $cmd_smtp('QUIT');
        fclose($sock);
        return $res;
    }

    $from_email = 'nao-responder@' . ($domain_host !== '127.0.0.1' && $domain_host !== 'localhost' ? $domain_host : 'grupovendamaistech.cloud');
    $headers = implode("\r\n", [
        'MIME-Version: 1.0',
        'Content-Type: text/html; charset=UTF-8',
        'From: DRE Juridico <' . $from_email . '>',
        'Reply-To: ' . ($reply_to !== '' ? $reply_to : $from_email),
        'X-Mailer: PHP/' . phpversion()
    ]);
    $is_local = in_array($domain_host, ['127.0.0.1', 'localhost'], true);
    if ($is_local) {
        $res['error'] = 'Configure um Token Resend ou SMTP (em Diagnóstico → Horas & Custo → Configurar Disparo Automático) para enviar do servidor local.';
    } elseif (function_exists('mail')) {
        $res['method'] = 'php_mail';
        $res['sent'] = @mail($to_email, $subject, $html_body, $headers, '-f' . $from_email);
        if (!$res['sent']) $res['sent'] = @mail($to_email, $subject, $html_body, $headers);
        if (!$res['sent']) $res['error'] = 'PHP mail() bloqueado pela hospedagem. Configure um Token Resend ou SMTP da Hostinger.';
    } else {
        $res['error'] = 'Configure um Token Resend ou SMTP para disparar e-mails.';
    }
    return $res;
}

$ctx = [
    'ep' => $ep_clean,
    'method' => $method,
    'body' => $body,
    'get_json' => $get_request_json,
    'token' => $auth_bearer_token,
    'sess' => $current_sess,
    'actor' => $actor_name,
    'is_purged' => (bool)dre_kv_get('base_purged', false),
];

$handlers = [
    'dre_dispatch_governance_pre',
    'dre_dispatch_auth',
    'dre_dispatch_timestudio_core',
    'dre_dispatch_bank_and_close',
    'dre_dispatch_timestudio_team',
    'dre_dispatch_productivity_crud',
    'dre_dispatch_ledger_and_catalog',
    'dre_dispatch_crm_and_dre',
    'dre_dispatch_productivity_reports',
];
foreach ($handlers as $fn) {
    $fn($ctx);
}

// Define código HTTP e tipo de conteúdo
http_response_code($http_code > 0 ? $http_code : 200);
if ($content_type) {
    header('Content-Type: ' . $content_type);
} else {
    header('Content-Type: application/json; charset=utf-8');
}

// Proteção Crítica UX/UI: Garante que NUNCA retorne string vazia com Content-Type application/json
if (empty($response)) {
    if ($http_code >= 400) {
        $response = json_encode(['detail' => 'Recurso não encontrado ou indisponível.'], JSON_UNESCAPED_UNICODE);
    } else {
        $response = json_encode(['ok' => true], JSON_UNESCAPED_UNICODE);
    }
}

// Retorna o corpo da resposta descomprimido
echo $response;
