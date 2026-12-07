<?php
/**
 * DRE Jurídico — Motor de Persistência Nativo Hostinger (Fachada: MySQL / SQLite / Contingência JSON)
 * Mantem todas as assinaturas dre_* preservando compatibilidade total.
 */

if (!defined('DRE_STORAGE_DIR')) {
    define('DRE_STORAGE_DIR', __DIR__ . '/storage');
}

function dre_ensure_storage_dir() {
    if (!is_dir(DRE_STORAGE_DIR)) {
        @mkdir(DRE_STORAGE_DIR, 0755, true);
    }
    $ht = DRE_STORAGE_DIR . '/.htaccess';
    if (!file_exists($ht)) {
        @file_put_contents($ht, "<IfModule mod_authz_core.c>\n    Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n    Order allow,deny\n    Deny from all\n</IfModule>\n");
    }
}

function dre_default_users_seed() {
    return [
        [
            'id' => 'usr-01',
            'email' => 'ogrupovendamais@gmail.com',
            'name' => 'Suporte Técnico Venda+ Tech',
            'role' => 'support',
            'title' => 'Suporte Técnico (Não Sócio)',
            'office_name' => 'Suporte Técnico Venda+ Tech',
            'password' => '@06130517Gvm',
        ],
    ];
}

function dre_legacy_json_map() {
    return [
        'entries'             => __DIR__ . '/entries_data.json',
        'deleted_entries'     => __DIR__ . '/deleted_entries.json',
        'customers'           => __DIR__ . '/customers_data.json',
        'contracts'           => __DIR__ . '/contracts_data.json',
        'accounts'            => __DIR__ . '/accounts_data.json',
        'bills'               => __DIR__ . '/bills_data.json',
        'professionals'       => __DIR__ . '/professionals_data.json',
        'worklogs'            => __DIR__ . '/worklogs_data.json',
        'timestudio_invites'  => __DIR__ . '/timestudio_invites.json',
        'custom_areas'        => __DIR__ . '/custom_areas.json',
        'bank_statements'     => __DIR__ . '/bank_statements.json',
    ];
}

require_once __DIR__ . '/lib/db_pdo.php';
require_once __DIR__ . '/lib/db_json.php';

function dre_kv_get($key, $default = null) {
    $pdo = dre_pdo($driver);
    if ($pdo) return dre_kv_get_pdo($pdo, $key, $default);
    $all = dre_json_read('settings.json', []);
    return array_key_exists($key, $all) ? $all[$key] : $default;
}

function dre_kv_set($key, $value) {
    $pdo = dre_pdo($driver);
    if ($pdo) {
        dre_kv_set_pdo($pdo, $key, $value);
        return;
    }
    $all = dre_json_read('settings.json', []);
    $all[$key] = $value;
    dre_json_write('settings.json', $all);
}

function dre_collection_get_all($collection) {
    $pdo = dre_pdo($driver);
    if ($pdo) return dre_collection_get_all_pdo($pdo, $collection);
    return dre_json_read(dre_collection_json_name($collection), []);
}

function dre_collection_save_all($collection, array $items) {
    $pdo = dre_pdo($driver);
    if ($pdo) {
        dre_collection_save_all_pdo($pdo, $collection, array_values($items));
        return;
    }
    dre_json_write(dre_collection_json_name($collection), array_values($items));
}

function dre_user_find($email) {
    $email = strtolower(trim($email));
    $pdo = dre_pdo($driver);
    if ($pdo) {
        $stmt = $pdo->prepare("SELECT * FROM dre_users WHERE LOWER(email) = ? LIMIT 1");
        $stmt->execute([$email]);
        $row = $stmt->fetch();
        return $row ?: null;
    }
    foreach (dre_json_read('users.json', []) as $u) {
        if (strtolower(trim($u['email'] ?? '')) === $email) return $u;
    }
    return null;
}

function dre_users_all() {
    $pdo = dre_pdo($driver);
    if ($pdo) {
        $rows = $pdo->query("SELECT id, email, name, role, title, office_name, mfa_enabled, created_at FROM dre_users ORDER BY id ASC")->fetchAll();
        return $rows ?: [];
    }
    return array_map(function($u) {
        unset($u['password_hash'], $u['mfa_secret']);
        return $u;
    }, dre_json_read('users.json', []));
}

function dre_user_delete($email) {
    $em = strtolower(trim((string)$email));
    if ($em === '') return false;
    $pdo = dre_pdo($driver);
    if ($pdo) {
        $pdo->prepare("DELETE FROM dre_sessions WHERE LOWER(email) = ?")->execute([$em]);
        $pdo->prepare("DELETE FROM dre_users WHERE LOWER(email) = ?")->execute([$em]);
        return true;
    }
    $users = array_values(array_filter(dre_json_read('users.json', []), function($u) use ($em) {
        return strtolower(trim($u['email'] ?? '')) !== $em;
    }));
    dre_sessions_revoke_all($em);
    dre_json_write('users.json', $users);
    return true;
}

function dre_users_purge_except($keep_email) {
    $keep = strtolower(trim((string)$keep_email));
    $pdo = dre_pdo($driver);
    if ($pdo) {
        if ($keep !== '') {
            $pdo->prepare("DELETE FROM dre_sessions WHERE LOWER(email) != ?")->execute([$keep]);
            $pdo->prepare("DELETE FROM dre_users WHERE LOWER(email) != ?")->execute([$keep]);
        } else {
            $pdo->exec("DELETE FROM dre_sessions");
            $pdo->exec("DELETE FROM dre_users");
        }
        return true;
    }
    $users = array_values(array_filter(dre_json_read('users.json', []), function($u) use ($keep) {
        return $keep !== '' && strtolower(trim($u['email'] ?? '')) === $keep;
    }));
    dre_json_write('users.json', $users);
    $sessions = array_filter(dre_json_read('sessions.json', []), function($s) use ($keep) {
        return $keep !== '' && strtolower(trim($s['email'] ?? '')) === $keep;
    });
    dre_json_write('sessions.json', $sessions);
    return true;
}

function dre_user_upsert(array $data) {
    $email = strtolower(trim($data['email'] ?? ''));
    if (empty($email)) return null;
    $existing = dre_user_find($email);
    $id = $data['id'] ?? ($existing['id'] ?? ('usr-' . uniqid()));
    $name = $data['name'] ?? ($existing['name'] ?? explode('@', $email)[0]);
    $role = $data['role'] ?? ($existing['role'] ?? 'editor');
    $title = $data['title'] ?? ($existing['title'] ?? '');
    $office = $data['office_name'] ?? ($existing['office_name'] ?? 'Almeida Braatz Advocacia');
    $hash = !empty($data['password']) ? password_hash($data['password'], PASSWORD_BCRYPT) : ($existing['password_hash'] ?? password_hash('123456', PASSWORD_BCRYPT));
    $mfa_enabled = isset($data['mfa_enabled']) ? (int)$data['mfa_enabled'] : (int)($existing['mfa_enabled'] ?? 0);
    $mfa_secret = $data['mfa_secret'] ?? ($existing['mfa_secret'] ?? '');
    $created_at = $existing['created_at'] ?? date('Y-m-d H:i:s');

    $pdo = dre_pdo($driver);
    if ($pdo) {
        if ($existing) {
            $stmt = $pdo->prepare("UPDATE dre_users SET name=?, role=?, title=?, office_name=?, password_hash=?, mfa_enabled=?, mfa_secret=? WHERE LOWER(email)=?");
            $stmt->execute([$name, $role, $title, $office, $hash, $mfa_enabled, $mfa_secret, $email]);
        } else {
            $stmt = $pdo->prepare("INSERT INTO dre_users (id, email, name, role, title, office_name, password_hash, mfa_enabled, mfa_secret, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
            $stmt->execute([$id, $email, $name, $role, $title, $office, $hash, $mfa_enabled, $mfa_secret, $created_at]);
        }
        return dre_user_find($email);
    }

    $users = dre_json_read('users.json', []);
    $record = [
        'id' => $id, 'email' => $email, 'name' => $name, 'role' => $role,
        'title' => $title, 'office_name' => $office, 'password_hash' => $hash,
        'mfa_enabled' => $mfa_enabled, 'mfa_secret' => $mfa_secret, 'created_at' => $created_at,
    ];
    $found = false;
    foreach ($users as &$u) {
        if (strtolower(trim($u['email'] ?? '')) === $email) {
            $u = $record;
            $found = true;
            break;
        }
    }
    unset($u);
    if (!$found) $users[] = $record;
    dre_json_write('users.json', $users);
    return $record;
}

function dre_session_create(array $user, $ttl = 28800) {
    $token = 'dre_nat_' . bin2hex(random_bytes(24));
    $hash = hash('sha256', $token);
    $now = time();
    $exp = $now + $ttl;
    $email = strtolower(trim($user['email'] ?? ''));
    $name = $user['name'] ?? 'Advogado Titular';
    $role = $user['role'] ?? 'admin';
    $office = $user['office_name'] ?? $user['office'] ?? 'Almeida Braatz Advocacia';

    $pdo = dre_pdo($driver);
    if ($pdo) {
        $stmt = $pdo->prepare("INSERT INTO dre_sessions (token_hash, email, name, role, office, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)");
        $stmt->execute([$hash, $email, $name, $role, $office, $exp, $now]);
    } else {
        $sessions = dre_json_read('sessions.json', []);
        $sessions[$hash] = ['email' => $email, 'name' => $name, 'role' => $role, 'office' => $office, 'expires_at' => $exp, 'created_at' => $now];
        dre_json_write('sessions.json', $sessions);
    }
    return $token;
}

function dre_session_get($token) {
    if (empty($token)) return null;
    $hash = hash('sha256', $token);
    $now = time();
    $pdo = dre_pdo($driver);
    if ($pdo) {
        $stmt = $pdo->prepare("SELECT * FROM dre_sessions WHERE token_hash = ? LIMIT 1");
        $stmt->execute([$hash]);
        $row = $stmt->fetch();
        if (!$row || (int)$row['expires_at'] < $now) return null;
        return $row;
    }
    $sessions = dre_json_read('sessions.json', []);
    $row = $sessions[$hash] ?? null;
    if (!$row || (int)($row['expires_at'] ?? 0) < $now) return null;
    return $row;
}

function dre_session_delete($token) {
    if (empty($token)) return;
    $hash = hash('sha256', $token);
    $pdo = dre_pdo($driver);
    if ($pdo) {
        $stmt = $pdo->prepare("DELETE FROM dre_sessions WHERE token_hash = ?");
        $stmt->execute([$hash]);
        return;
    }
    $sessions = dre_json_read('sessions.json', []);
    unset($sessions[$hash]);
    dre_json_write('sessions.json', $sessions);
}

function dre_sessions_revoke_all($email) {
    $email = strtolower(trim($email));
    $pdo = dre_pdo($driver);
    if ($pdo) {
        $stmt = $pdo->prepare("DELETE FROM dre_sessions WHERE LOWER(email) = ?");
        $stmt->execute([$email]);
        return;
    }
    $sessions = array_filter(dre_json_read('sessions.json', []), function($s) use ($email) {
        return strtolower(trim($s['email'] ?? '')) !== $email;
    });
    dre_json_write('sessions.json', $sessions);
}

function dre_audit_add($actor, $action, $target_id) {
    $now = date('Y-m-d H:i:s');
    $pdo = dre_pdo($driver);
    if ($pdo) {
        $stmt = $pdo->prepare("INSERT INTO dre_audit_logs (timestamp, actor, action, target_id) VALUES (?, ?, ?, ?)");
        $stmt->execute([$now, $actor, $action, $target_id]);
        return;
    }
    $logs = dre_json_read('audit_logs.json', []);
    array_unshift($logs, ['timestamp' => $now, 'actor' => $actor, 'action' => $action, 'target_id' => $target_id]);
    dre_json_write('audit_logs.json', array_slice($logs, 0, 200));
}

function dre_audit_list($limit = 100) {
    $limit = max(1, min(500, (int)$limit));
    $pdo = dre_pdo($driver);
    if ($pdo) {
        $stmt = $pdo->prepare("SELECT timestamp, actor, action, target_id FROM dre_audit_logs ORDER BY id DESC LIMIT ?");
        $stmt->bindValue(1, $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll() ?: [];
    }
    return array_slice(dre_json_read('audit_logs.json', []), 0, $limit);
}
