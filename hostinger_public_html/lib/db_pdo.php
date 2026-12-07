<?php
/**
 * Driver PDO (MySQL e SQLite) para persistencia do DRE Juridico.
 */

function dre_pdo(&$driver_out = null) {
    static $pdo = false;
    static $driver = 'json';

    if ($pdo !== false) {
        $driver_out = $driver;
        return $pdo;
    }

    dre_ensure_storage_dir();
    $cfg_file = dirname(__DIR__) . '/db_config.php';
    $cfg = file_exists($cfg_file) ? @include $cfg_file : null;
    if (!is_array($cfg)) $cfg = [];

    $env_host = getenv('DRE_DB_HOST') ?: ($cfg['host'] ?? '');
    $env_port = getenv('DRE_DB_PORT') ?: ($cfg['port'] ?? 3306);
    $env_db   = getenv('DRE_DB_NAME') ?: ($cfg['database'] ?? '');
    $env_user = getenv('DRE_DB_USER') ?: ($cfg['username'] ?? '');
    $env_pass = getenv('DRE_DB_PASS') ?: ($cfg['password'] ?? '');
    $want_driver = strtolower($cfg['driver'] ?? (!empty($env_db) ? 'mysql' : 'sqlite'));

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
        return;
    }

    $pdo->exec("CREATE TABLE IF NOT EXISTS dre_records (
        collection TEXT NOT NULL,
        id TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        payload TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (collection, id)
    )");
    $pdo->exec("CREATE INDEX IF NOT EXISTS idx_records_col_order ON dre_records (collection, sort_order)");

    $pdo->exec("CREATE TABLE IF NOT EXISTS dre_users (
        id TEXT PRIMARY KEY,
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
        token_hash TEXT PRIMARY KEY,
        email TEXT NOT NULL,
        name TEXT NOT NULL,
        role TEXT NOT NULL,
        office TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL
    )");
    $pdo->exec("CREATE INDEX IF NOT EXISTS idx_sessions_email ON dre_sessions (email)");

    $pdo->exec("CREATE TABLE IF NOT EXISTS dre_audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        timestamp TEXT NOT NULL,
        actor TEXT NOT NULL,
        action TEXT NOT NULL,
        target_id TEXT NOT NULL
    )");

    $pdo->exec("CREATE TABLE IF NOT EXISTS dre_settings (
        setting_key TEXT PRIMARY KEY,
        setting_value TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )");
}

function dre_bootstrap_initial_data(PDO $pdo, $driver) {
    $users_seeded = dre_kv_get_pdo($pdo, 'users_seeded', null);
    if ($users_seeded === null) {
        $cnt = (int)$pdo->query("SELECT COUNT(*) FROM dre_users")->fetchColumn();
        if ($cnt === 0) {
            $stmt = $pdo->prepare("INSERT INTO dre_users (id, email, name, role, title, office_name, password_hash, mfa_enabled, mfa_secret, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, '', ?)");
            $now = date('Y-m-d H:i:s');
            foreach (dre_default_users_seed() as $u) {
                $stmt->execute([
                    $u['id'], $u['email'], $u['name'], $u['role'],
                    $u['title'], $u['office_name'],
                    password_hash($u['password'], PASSWORD_BCRYPT), $now,
                ]);
            }
        }
        dre_kv_set_pdo($pdo, 'users_seeded', date('c'));
    }

    foreach (dre_legacy_json_map() as $col => $file) {
        if (!file_exists($file)) continue;
        $imp_key = 'legacy_json_imported_' . $col;
        if (dre_kv_get_pdo($pdo, $imp_key, null) !== null) continue;

        $raw = @file_get_contents($file);
        $arr = json_decode($raw, true);
        if (!is_array($arr) || empty($arr)) continue;

        $check = $pdo->prepare("SELECT COUNT(*) FROM dre_records WHERE collection = ?");
        $check->execute([$col]);
        if ((int)$check->fetchColumn() === 0) {
            dre_collection_save_all_pdo($pdo, $col, $arr);
        }
        dre_kv_set_pdo($pdo, $imp_key, date('c'));
    }
    if (dre_kv_get_pdo($pdo, 'legacy_json_migrated', null) === null) {
        dre_kv_set_pdo($pdo, 'legacy_json_migrated', date('c'));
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

function dre_collection_get_all_pdo(PDO $pdo, $collection) {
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
        $seen_ids = [];
        foreach ($items as $item) {
            if (is_array($item)) {
                $id = (string)($item['id'] ?? $item['professional_id'] ?? ('rec-' . $idx . '-' . uniqid()));
            } else {
                $id = 'val-' . $idx . '-' . md5((string)$item);
            }
            if (isset($seen_ids[$id])) continue;
            $seen_ids[$id] = true;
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
