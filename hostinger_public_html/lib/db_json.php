<?php
/**
 * Driver de contingencia em arquivos JSON (storage/*.json) para ambientes sem PDO.
 */

function dre_json_read($filename, $default = []) {
    $f = DRE_STORAGE_DIR . '/' . $filename;
    if (!file_exists($f)) return $default;
    $decoded = json_decode(@file_get_contents($f), true);
    return is_array($decoded) ? $decoded : $default;
}

function dre_json_write($filename, array $data) {
    $f = DRE_STORAGE_DIR . '/' . $filename;
    @file_put_contents($f, json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE), LOCK_EX);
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
        dre_json_write('users.json', $users);
    }

    $flag = DRE_STORAGE_DIR . '/.legacy_migrated';
    if (!file_exists($flag)) {
        foreach (dre_legacy_json_map() as $col => $legacy_file) {
            $dest = DRE_STORAGE_DIR . '/col_' . $col . '.json';
            if (!file_exists($dest) && file_exists($legacy_file)) {
                $arr = json_decode(@file_get_contents($legacy_file), true);
                if (is_array($arr) && !empty($arr)) {
                    dre_json_write('col_' . $col . '.json', $arr);
                }
            }
        }
        @file_put_contents($flag, date('c'));
    }
}

function dre_collection_json_name($collection) {
    return 'col_' . preg_replace('/[^a-zA-Z0-9_-]/', '_', $collection) . '.json';
}
