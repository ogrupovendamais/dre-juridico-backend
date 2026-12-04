<?php
/**
 * DRE Jurídico — Motor de Persistência Nativo Hostinger (MySQL / SQLite / Contingência JSON)
 * Elimina 100% a dependência do Render e protege os dados contra sobrescrita em atualizações.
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

/**
 * Retorna instância PDO (MySQL se configurado em db_config.php, senão SQLite em storage/)
 * ou null caso nenhum driver PDO esteja disponível no ambiente.
 */
function dre_pdo(&$driver_out = null) {
    static $pdo = false;
    static $driver = 'json';

    if ($pdo !== false) {
        $driver_out = $driver;
        return $pdo;
    }

    dre_ensure_storage_dir();
    $cfg_file = __DIR__ . '/db_config.php';
    $cfg = file_exists($cfg_file) ? @include $cfg_file : null;
    if (!is_array($cfg)) $cfg = [];

    $env_host = getenv('DRE_DB_HOST') ?: ($cfg['host'] ?? '');
    $env_port = getenv('DRE_DB_PORT') ?: ($cfg['port'] ?? 3306);
    $env_db   = getenv('DRE_DB_NAME') ?: ($cfg['database'] ?? '');
    $env_user = getenv('DRE_DB_USER') ?: ($cfg['username'] ?? '');
    $env_pass = getenv('DRE_DB_PASS') ?: ($cfg['password'] ?? '');
    $want_driver = strtolower($cfg['driver'] ?? (!empty($env_db) ? 'mysql' : 'sqlite'));

    // 1. Tenta MySQL da Hostinger se configurado
    if ($want_driver === 'mysql' && !empty($env_db) && !empty($env_user) && class_exists('PDO') && in_array('mysql', PDO::getAvailableDrivers(), true)) {
        try {
            $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $env_host ?: 'localhost', intval($env_port ?: 3306), $env_db);
            $pdo = new PDO($dsn, $env_user, $env_pass, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
            ]);
            $driver = 'mysql';
            dre_init_schema($pdo, $driver);
            dre_bootstrap_initial_data($pdo, $driver);
            $driver_out = $driver;
            return $pdo;
        } catch (Throwable $e) {
            $pdo = false;
        }
    }

    // 2. SQLite protegido em storage/dre_database.sqlite (Zero configuração)
    if (class_exists('PDO') && in_array('sqlite', PDO::getAvailableDrivers(), true)) {
        try {
            $sqlite_path = DRE_STORAGE_DIR . '/dre_database.sqlite';
            $pdo = new PDO('sqlite:' . $sqlite_path, null, null, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            ]);
            $pdo->exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON;');
            $driver = 'sqlite';
            dre_init_schema($pdo, $driver);
            dre_bootstrap_initial_data($pdo, $driver);
            $driver_out = $driver;
            return $pdo;
        } catch (Throwable $e) {
            $pdo = false;
        }
    }

    // 3. Fallback seguro em storage/*.json (ex: CLI mínimo sem extensão pdo_sqlite)
    $pdo = null;
    $driver = 'json';
    dre_bootstrap_json_store();
    $driver_out = $driver;
    return null;
}

function dre_init_schema(PDO $pdo, $driver) {
    if ($driver === 'mysql') {
        $pdo->exec("CREATE TABLE IF NOT EXISTS dre_records (
            collection VARCHAR(64) NOT NULL,
            id VARCHAR(128) NOT NULL,
            sort_order INT NOT NULL DEFAULT 0,
            payload LONGTEXT NOT NULL,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (collection, id),
            INDEX idx_collection_order (collection, sort_order)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        $pdo->exec("CREATE TABLE IF NOT EXISTS dre_users (
            id VARCHAR(64) NOT NULL PRIMARY KEY,
            email VARCHAR(190) NOT NULL UNIQUE,
            name VARCHAR(190) NOT NULL,
            role VARCHAR(32) NOT NULL DEFAULT 'editor',
            title VARCHAR(120) DEFAULT '',
            office_name VARCHAR(190) DEFAULT '',
            password_hash VARCHAR(255) NOT NULL,
            mfa_enabled TINYINT(1) NOT NULL DEFAULT 0,
            mfa_secret VARCHAR(64) DEFAULT '',
            created_at DATETIME NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        $pdo->exec("CREATE TABLE IF NOT EXISTS dre_sessions (
            token_hash VARCHAR(64) NOT NULL PRIMARY KEY,
            email VARCHAR(190) NOT NULL,
            name VARCHAR(190) NOT NULL,
            role VARCHAR(32) NOT NULL,
            office VARCHAR(190) NOT NULL,
            expires_at INT NOT NULL,
            created_at INT NOT NULL,
            INDEX idx_sess_email (email)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        $pdo->exec("CREATE TABLE IF NOT EXISTS dre_audit_logs (
            id BIGINT AUTO_INCREMENT PRIMARY KEY,
            timestamp DATETIME NOT NULL,
            actor VARCHAR(190) NOT NULL,
            action VARCHAR(120) NOT NULL,
            target_id VARCHAR(190) NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        $pdo->exec("CREATE TABLE IF NOT EXISTS dre_settings (
            setting_key VARCHAR(128) NOT NULL PRIMARY KEY,
            setting_value LONGTEXT NOT NULL,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    } else {
        $pdo->exec("CREATE TABLE IF NOT EXISTS dre_records (
            collection TEXT NOT NULL,
            id TEXT NOT NULL,
            sort_order INTEGER NOT NULL DEFAULT 0,
            payload TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            PRIMARY KEY (collection, id)
        )");
        $pdo->exec("CREATE INDEX IF NOT EXISTS idx_records_col ON dre_records (collection, sort_order)");

        $pdo->exec("CREATE TABLE IF NOT EXISTS dre_users (
            id TEXT NOT NULL PRIMARY KEY,
            email TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'editor',
            title TEXT DEFAULT '',
            office_name TEXT DEFAULT '',
            password_hash TEXT NOT NULL,
            mfa_enabled INTEGER NOT NULL DEFAULT 0,
            mfa_secret TEXT DEFAULT '',
            created_at TEXT NOT NULL
        )");

        $pdo->exec("CREATE TABLE IF NOT EXISTS dre_sessions (
            token_hash TEXT NOT NULL PRIMARY KEY,
            email TEXT NOT NULL,
            name TEXT NOT NULL,
            role TEXT NOT NULL,
            office TEXT NOT NULL,
            expires_at INTEGER NOT NULL,
            created_at INTEGER NOT NULL
        )");
        $pdo->exec("CREATE INDEX IF NOT EXISTS idx_sess_email ON dre_sessions (email)");

        $pdo->exec("CREATE TABLE IF NOT EXISTS dre_audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp TEXT NOT NULL,
            actor TEXT NOT NULL,
            action TEXT NOT NULL,
            target_id TEXT NOT NULL
        )");

        $pdo->exec("CREATE TABLE IF NOT EXISTS dre_settings (
            setting_key TEXT NOT NULL PRIMARY KEY,
            setting_value TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )");
    }
}

function dre_default_users_seed() {
    return [
        [
            'id' => 'usr-01',
            'email' => 'danielle.braatz@hotmail.com',
            'name' => 'Dra. Danielle Braatz',
            'role' => 'admin',
            'title' => 'Sócia Titular',
            'office_name' => 'Almeida Braatz Advocacia',
            'password' => 'Almeidabraatzadvocacia',
        ],
        [
            'id' => 'usr-02',
            'email' => 'admin@vendamaistech.com.br',
            'name' => 'Suporte Técnico Venda+ Tech',
            'role' => 'support',
            'title' => 'Suporte Técnico (Não Sócio)',
            'office_name' => 'Suporte Técnico Venda+ Tech',
            'password' => 'admin12345678',
        ],
        [
            'id' => 'usr-03',
            'email' => 'ogrupovendamais@gmail.com',
            'name' => 'Desenvolvedor Venda+ Tech',
            'role' => 'admin',
            'title' => 'Administrador Técnico',
            'office_name' => 'Venda+ Tech Advocacia',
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

function dre_bootstrap_initial_data(PDO $pdo, $driver) {
    // 1. Seed de usuários padrão se a tabela estiver vazia
    $cnt = (int)$pdo->query("SELECT COUNT(*) FROM dre_users")->fetchColumn();
    if ($cnt === 0) {
        $stmt = $pdo->prepare("INSERT INTO dre_users (id, email, name, role, title, office_name, password_hash, mfa_enabled, mfa_secret, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, '', ?)");
        $now = date('Y-m-d H:i:s');
        foreach (dre_default_users_seed() as $u) {
            $stmt->execute([
                $u['id'],
                $u['email'],
                $u['name'],
                $u['role'],
                $u['title'],
                $u['office_name'],
                password_hash($u['password'], PASSWORD_BCRYPT),
                $now,
            ]);
        }
    }

    // 2. Migração automática única de arquivos JSON legados (caso existam dados no servidor)
    $migrated = dre_kv_get_pdo($pdo, 'legacy_json_migrated', null);
    if ($migrated === null) {
        foreach (dre_legacy_json_map() as $col => $file) {
            if (!file_exists($file)) continue;
            $raw = @file_get_contents($file);
            $arr = json_decode($raw, true);
            if (!is_array($arr) || empty($arr)) continue;

            // Só importa se a coleção no banco ainda estiver vazia
            $check = $pdo->prepare("SELECT COUNT(*) FROM dre_records WHERE collection = ?");
            $check->execute([$col]);
            if ((int)$check->fetchColumn() === 0) {
                dre_collection_save_all_pdo($pdo, $col, $arr);
            }
        }
        dre_kv_set_pdo($pdo, 'legacy_json_migrated', date('c'));
    }
}

function dre_bootstrap_json_store() {
    dre_ensure_storage_dir();
    $users_file = DRE_STORAGE_DIR . '/users.json';
    if (!file_exists($users_file)) {
        $users = [];
        $now = date('Y-m-d H:i:s');
        foreach (dre_default_users_seed() as $u) {
            $users[] = [
                'id' => $u['id'],
                'email' => $u['email'],
                'name' => $u['name'],
                'role' => $u['role'],
                'title' => $u['title'],
                'office_name' => $u['office_name'],
                'password_hash' => password_hash($u['password'], PASSWORD_BCRYPT),
                'mfa_enabled' => 0,
                'mfa_secret' => '',
                'created_at' => $now,
            ];
        }
        @file_put_contents($users_file, json_encode($users, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    }

    $flag = DRE_STORAGE_DIR . '/.legacy_migrated';
    if (!file_exists($flag)) {
        foreach (dre_legacy_json_map() as $col => $legacy_file) {
            $dest = DRE_STORAGE_DIR . '/col_' . $col . '.json';
            if (!file_exists($dest) && file_exists($legacy_file)) {
                $arr = json_decode(@file_get_contents($legacy_file), true);
                if (is_array($arr) && !empty($arr)) {
                    @file_put_contents($dest, json_encode($arr, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
                }
            }
        }
        @file_put_contents($flag, date('c'));
    }
}

function dre_kv_get_pdo(PDO $pdo, $key, $default = null) {
    $stmt = $pdo->prepare("SELECT setting_value FROM dre_settings WHERE setting_key = ?");
    $stmt->execute([$key]);
    $val = $stmt->fetchColumn();
    if ($val === false) return $default;
    $decoded = json_decode($val, true);
    return (json_last_error() === JSON_ERROR_NONE) ? $decoded : $val;
}

function dre_kv_set_pdo(PDO $pdo, $key, $value) {
    $encoded = is_string($value) ? $value : json_encode($value, JSON_UNESCAPED_UNICODE);
    $now = date('Y-m-d H:i:s');
    $driver = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
    if ($driver === 'mysql') {
        $stmt = $pdo->prepare("INSERT INTO dre_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)");
        $stmt->execute([$key, $encoded]);
    } else {
        $stmt = $pdo->prepare("INSERT OR REPLACE INTO dre_settings (setting_key, setting_value, updated_at) VALUES (?, ?, ?)");
        $stmt->execute([$key, $encoded, $now]);
    }
}

function dre_kv_get($key, $default = null) {
    $pdo = dre_pdo($driver);
    if ($pdo) return dre_kv_get_pdo($pdo, $key, $default);
    $f = DRE_STORAGE_DIR . '/settings.json';
    $all = file_exists($f) ? (json_decode(@file_get_contents($f), true) ?: []) : [];
    return array_key_exists($key, $all) ? $all[$key] : $default;
}

function dre_kv_set($key, $value) {
    $pdo = dre_pdo($driver);
    if ($pdo) {
        dre_kv_set_pdo($pdo, $key, $value);
        return;
    }
    $f = DRE_STORAGE_DIR . '/settings.json';
    $all = file_exists($f) ? (json_decode(@file_get_contents($f), true) ?: []) : [];
    $all[$key] = $value;
    @file_put_contents($f, json_encode($all, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
}

function dre_collection_get_all($collection) {
    $pdo = dre_pdo($driver);
    if ($pdo) {
        $stmt = $pdo->prepare("SELECT payload FROM dre_records WHERE collection = ? ORDER BY sort_order ASC");
        $stmt->execute([$collection]);
        $rows = $stmt->fetchAll(PDO::FETCH_COLUMN);
        $out = [];
        foreach ($rows as $r) {
            $item = json_decode($r, true);
            if ($item !== null) $out[] = $item;
        }
        return $out;
    }
    $f = DRE_STORAGE_DIR . '/col_' . preg_replace('/[^a-zA-Z0-9_-]/', '_', $collection) . '.json';
    if (!file_exists($f)) return [];
    $data = json_decode(@file_get_contents($f), true);
    return is_array($data) ? $data : [];
}

function dre_collection_save_all_pdo(PDO $pdo, $collection, array $items) {
    $pdo->beginTransaction();
    try {
        $del = $pdo->prepare("DELETE FROM dre_records WHERE collection = ?");
        $del->execute([$collection]);

        $now = date('Y-m-d H:i:s');
        $driver = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
        if ($driver === 'mysql') {
            $ins = $pdo->prepare("INSERT INTO dre_records (collection, id, sort_order, payload) VALUES (?, ?, ?, ?)");
        } else {
            $ins = $pdo->prepare("INSERT INTO dre_records (collection, id, sort_order, payload, updated_at) VALUES (?, ?, ?, ?, ?)");
        }

        $idx = 0;
        foreach ($items as $item) {
            if (is_array($item)) {
                $id = (string)($item['id'] ?? $item['professional_id'] ?? ('rec-' . $idx . '-' . uniqid()));
            } else {
                $id = 'val-' . $idx . '-' . md5((string)$item);
            }
            $json = json_encode($item, JSON_UNESCAPED_UNICODE);
            if ($driver === 'mysql') {
                $ins->execute([$collection, $id, $idx, $json]);
            } else {
                $ins->execute([$collection, $id, $idx, $json, $now]);
            }
            $idx++;
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

function dre_collection_save_all($collection, array $items) {
    $pdo = dre_pdo($driver);
    if ($pdo) {
        dre_collection_save_all_pdo($pdo, $collection, array_values($items));
        return;
    }
    $f = DRE_STORAGE_DIR . '/col_' . preg_replace('/[^a-zA-Z0-9_-]/', '_', $collection) . '.json';
    @file_put_contents($f, json_encode(array_values($items), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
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
    $f = DRE_STORAGE_DIR . '/users.json';
    $users = file_exists($f) ? (json_decode(@file_get_contents($f), true) ?: []) : [];
    foreach ($users as $u) {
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
    $f = DRE_STORAGE_DIR . '/users.json';
    $users = file_exists($f) ? (json_decode(@file_get_contents($f), true) ?: []) : [];
    return array_map(function($u) {
        unset($u['password_hash'], $u['mfa_secret']);
        return $u;
    }, $users);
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
    $f = DRE_STORAGE_DIR . '/users.json';
    $users = file_exists($f) ? (json_decode(@file_get_contents($f), true) ?: []) : [];
    $users = array_values(array_filter($users, function($u) use ($em) {
        return strtolower(trim($u['email'] ?? '')) !== $em;
    }));
    @file_put_contents($f, json_encode($users, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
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
    $f = DRE_STORAGE_DIR . '/users.json';
    $users = file_exists($f) ? (json_decode(@file_get_contents($f), true) ?: []) : [];
    $users = array_values(array_filter($users, function($u) use ($keep) {
        return $keep !== '' && strtolower(trim($u['email'] ?? '')) === $keep;
    }));
    @file_put_contents($f, json_encode($users, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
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

    $f = DRE_STORAGE_DIR . '/users.json';
    $users = file_exists($f) ? (json_decode(@file_get_contents($f), true) ?: []) : [];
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
    if (!$found) $users[] = $record;
    @file_put_contents($f, json_encode($users, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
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
        $f = DRE_STORAGE_DIR . '/sessions.json';
        $sessions = file_exists($f) ? (json_decode(@file_get_contents($f), true) ?: []) : [];
        $sessions[$hash] = ['email' => $email, 'name' => $name, 'role' => $role, 'office' => $office, 'expires_at' => $exp, 'created_at' => $now];
        @file_put_contents($f, json_encode($sessions, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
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
    $f = DRE_STORAGE_DIR . '/sessions.json';
    $sessions = file_exists($f) ? (json_decode(@file_get_contents($f), true) ?: []) : [];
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
    $f = DRE_STORAGE_DIR . '/sessions.json';
    $sessions = file_exists($f) ? (json_decode(@file_get_contents($f), true) ?: []) : [];
    unset($sessions[$hash]);
    @file_put_contents($f, json_encode($sessions, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
}

function dre_sessions_revoke_all($email) {
    $email = strtolower(trim($email));
    $pdo = dre_pdo($driver);
    if ($pdo) {
        $stmt = $pdo->prepare("DELETE FROM dre_sessions WHERE LOWER(email) = ?");
        $stmt->execute([$email]);
        return;
    }
    $f = DRE_STORAGE_DIR . '/sessions.json';
    $sessions = file_exists($f) ? (json_decode(@file_get_contents($f), true) ?: []) : [];
    $sessions = array_filter($sessions, function($s) use ($email) {
        return strtolower(trim($s['email'] ?? '')) !== $email;
    });
    @file_put_contents($f, json_encode($sessions, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
}

function dre_audit_add($actor, $action, $target_id) {
    $now = date('Y-m-d H:i:s');
    $pdo = dre_pdo($driver);
    if ($pdo) {
        $stmt = $pdo->prepare("INSERT INTO dre_audit_logs (timestamp, actor, action, target_id) VALUES (?, ?, ?, ?)");
        $stmt->execute([$now, $actor, $action, $target_id]);
        return;
    }
    $f = DRE_STORAGE_DIR . '/audit_logs.json';
    $logs = file_exists($f) ? (json_decode(@file_get_contents($f), true) ?: []) : [];
    array_unshift($logs, ['timestamp' => $now, 'actor' => $actor, 'action' => $action, 'target_id' => $target_id]);
    $logs = array_slice($logs, 0, 200);
    @file_put_contents($f, json_encode($logs, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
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
    $f = DRE_STORAGE_DIR . '/audit_logs.json';
    $logs = file_exists($f) ? (json_decode(@file_get_contents($f), true) ?: []) : [];
    return array_slice($logs, 0, $limit);
}
