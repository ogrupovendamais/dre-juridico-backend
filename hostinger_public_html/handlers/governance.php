<?php
/**
 * Handlers de Governanca, Infraestrutura, Conta, Planejamento (write) e Metas (write).
 * Mantem exatamente a precedencia original do proxy.php.
 */
function dre_dispatch_governance_pre(array $ctx) {
    $ep_clean = $ctx['ep'];
    $method = $ctx['method'];
    $body = $ctx['body'];
    $get_request_json = $ctx['get_json'];
    $current_sess = $ctx['sess'];
    $actor_name = $ctx['actor'];

    if ($ep_clean === 'health' && $method === 'GET') {
        dre_pdo($db_driver);
        json_response(['ok' => true, 'engine' => 'hostinger-native', 'db_driver' => $db_driver]);
    }

    // 0.0 /api/offices/register
    if ($ep_clean === 'offices/register' && $method === 'POST' && !empty($body)) {
        $req = json_decode($body, true);
        if (!empty($req['email']) && !empty($req['office_name'])) {
            $email_key = strtolower(trim($req['email']));
            $u = dre_user_upsert([
                'email' => $email_key,
                'name' => !empty($req['name']) ? trim($req['name']) : 'Advogado Titular',
                'office_name' => trim($req['office_name']),
                'password' => !empty($req['password']) ? trim($req['password']) : '123456',
                'role' => !empty($req['role']) ? trim($req['role']) : 'admin',
                'title' => 'Sócio Titular',
            ]);
            dre_audit_add($email_key, 'Cadastro de Escritório', trim($req['office_name']));
            json_response([
                'ok' => true,
                'office_name' => $u['office_name'],
                'email' => $u['email'],
                'name' => $u['name'],
                'role' => $u['role']
            ]);
        }
    }

    // 0.01 /api/governance/purge-test-data
    if ($ep_clean === 'governance/purge-test-data' && $method === 'POST') {
        dre_kv_set('base_purged', true);
        $cols_to_purge = ['entries', 'deleted_entries', 'worklogs', 'timestudio_invites', 'custom_areas', 'contracts', 'customers', 'bills', 'professionals', 'accounts', 'bank_statements'];
        foreach ($cols_to_purge as $c) {
            dre_collection_save_all($c, []);
        }
        dre_audit_add($actor_name, 'Limpeza de Base de Testes', 'Todas as coleções');
        json_response(['ok' => true, 'message' => 'Base de testes limpa com sucesso. Todos os lançamentos e apontamentos foram resetados para produção.']);
    }

    // 0.02 /api/governance/users
    if ($ep_clean === 'governance/users') {
        if ($method === 'POST') {
            $input = $get_request_json();
            $em = strtolower(trim($input['email'] ?? ''));
            $r = trim($input['role'] ?? 'editor');
            $pw = trim($input['password'] ?? '123456');
            $mail_res = ['sent' => false, 'method' => 'none', 'error' => 'E-mail não informado.'];
            if (!empty($em)) {
                if ($em === 'admin@vendamaistech.com.br') {
                    $r = 'support';
                }
                $office_name = trim((string)($current_sess['office'] ?? 'Venda+ Tech Advocacia'));
                $saved_u = dre_user_upsert([
                    'email' => $em,
                    'name' => trim($input['name'] ?? explode('@', $em)[0]),
                    'role' => $r,
                    'password' => $pw,
                    'office_name' => $office_name,
                ]);
                if (!$saved_u) {
                    json_response(['detail' => 'Falha ao gravar usuário no banco de dados.'], 500);
                }
                dre_audit_add($actor_name, 'Cadastro de Usuário', $em);

                $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
                $host = $_SERVER['HTTP_HOST'] ?? 'dre.grupovendamaistech.cloud';
                $login_url = $scheme . '://' . $host . '/';
                $role_labels = ['admin' => 'Administrador', 'editor' => 'Editor (Financeiro)', 'viewer' => 'Visualizador (Leitura)', 'support' => 'Suporte Técnico'];
                $role_label = $role_labels[$r] ?? $r;
                $safe_office = htmlspecialchars($office_name, ENT_QUOTES, 'UTF-8');
                $safe_em = htmlspecialchars($em, ENT_QUOTES, 'UTF-8');
                $safe_pw = htmlspecialchars($pw, ENT_QUOTES, 'UTF-8');
                $safe_role = htmlspecialchars($role_label, ENT_QUOTES, 'UTF-8');
                $safe_url = htmlspecialchars($login_url, ENT_QUOTES, 'UTF-8');

                $welcome_html = "<!DOCTYPE html><html><body style=\"font-family:Arial,sans-serif;color:#1e293b;line-height:1.6;\">"
                    . "<div style=\"max-width:560px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;\">"
                    . "<h2 style=\"color:#010E38;margin-top:0;\">Seu acesso ao DRE Jurídico foi liberado</h2>"
                    . "<p>Você recebeu acesso ao painel de <strong>{$safe_office}</strong> com o perfil <strong>{$safe_role}</strong>.</p>"
                    . "<div style=\"background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:14px;margin:16px 0;\">"
                    . "<div><strong>E-mail de acesso:</strong> {$safe_em}</div>"
                    . "<div><strong>Senha temporária:</strong> <code>{$safe_pw}</code></div>"
                    . "</div>"
                    . "<p style=\"margin:20px 0;\"><a href=\"{$safe_url}\" style=\"background:#010E38;color:#ffffff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block;\">Acessar DRE Jurídico</a></p>"
                    . "<p style=\"font-size:12px;color:#64748b;\">Por segurança, recomendamos alterar sua senha em <strong>Usuários → Segurança da Conta</strong> após o primeiro acesso.</p>"
                    . "</div></body></html>";
                $mail_res = dre_send_transactional_email($em, "Seu acesso ao DRE Jurídico · {$office_name}", $welcome_html, trim((string)($current_sess['email'] ?? '')));
            }
            json_response([
                'ok' => true,
                'email' => $em,
                'email_sent' => (bool)$mail_res['sent'],
                'email_method' => $mail_res['method'],
                'email_error' => $mail_res['error']
            ], 201);
        }

        $all_users = dre_users_all();
        $gov_users = [];
        foreach ($all_users as $u) {
            $em = strtolower(trim($u['email'] ?? ''));
            if (strpos($em, 'camila.silveira') !== false) continue;
            if ($em === 'admin@vendamaistech.com.br' || strpos($em, 'vendamais') !== false) {
                if ($em === 'admin@vendamaistech.com.br') {
                    $u['role'] = 'support';
                    $u['title'] = 'Suporte Técnico (Não Sócio)';
                }
            }
            $gov_users[] = $u;
        }
        json_response($gov_users);
    }

    // 0.02b /api/governance/users/purge-others e DELETE /api/governance/users/{email}
    if ($ep_clean === 'governance/users/purge-others' && $method === 'POST') {
        $keep_email = strtolower(trim((string)($current_sess['email'] ?? '')));
        dre_users_purge_except($keep_email);
        dre_audit_add($actor_name, 'Limpeza de Acessos Secundários', $keep_email ?: 'Todos');
        json_response(['ok' => true, 'kept' => $keep_email]);
    }

    if (preg_match('#^governance/users/(.+)$#', $ep_clean, $m_usr) && $method === 'DELETE') {
        $target_email = strtolower(trim(rawurldecode($m_usr[1])));
        $my_email = strtolower(trim((string)($current_sess['email'] ?? '')));
        if ($target_email === '' || $target_email === $my_email) {
            json_response(['detail' => 'Não é possível excluir a conta administradora atualmente logada.'], 400);
        }
        dre_user_delete($target_email);
        dre_audit_add($actor_name, 'Revogação de Acesso', $target_email);
        json_response(['ok' => true, 'deleted' => $target_email]);
    }

    // 0.03 /api/governance/audit
    if (strpos($ep_clean, 'governance/audit') === 0) {
        $logs = dre_audit_list(100);
        if (empty($logs)) {
            $logs = [
                ['timestamp' => date('Y-m-d H:i:s'), 'actor' => $actor_name, 'action' => 'Acesso ao Sistema', 'target_id' => 'Painel DRE Jurídico']
            ];
        }
        json_response($logs);
    }

    // 0.04 /api/account/*
    if ($ep_clean === 'account/mfa/status') {
        $u = $current_sess ? dre_user_find($current_sess['email']) : null;
        $enabled = $u ? !empty($u['mfa_enabled']) : false;
        json_response(['enabled' => $enabled, 'status' => $enabled ? 'active' : 'inactive']);
    }
    if ($ep_clean === 'account/mfa/setup' && $method === 'POST') {
        $secret = strtoupper(bin2hex(random_bytes(8)));
        if ($current_sess) {
            dre_user_upsert(['email' => $current_sess['email'], 'mfa_secret' => $secret]);
        }
        json_response(['secret' => $secret, 'otpauth_url' => 'otpauth://totp/DREJuridico:' . urlencode($current_sess['email'] ?? 'admin') . '?secret=' . $secret . '&issuer=DREJuridico']);
    }
    if ($ep_clean === 'account/mfa/confirm' && $method === 'POST') {
        if ($current_sess) {
            dre_user_upsert(['email' => $current_sess['email'], 'mfa_enabled' => 1]);
            dre_audit_add($actor_name, 'Ativação MFA', $current_sess['email']);
        }
        json_response(['ok' => true, 'enabled' => true]);
    }
    if ($ep_clean === 'account/change-password' && $method === 'POST') {
        $input = $get_request_json();
        $new_pw = trim($input['new_password'] ?? '');
        if (strlen($new_pw) < 6 || !$current_sess) {
            json_response(['detail' => 'Nova senha deve ter pelo menos 6 caracteres.'], 400);
        }
        dre_user_upsert(['email' => $current_sess['email'], 'password' => $new_pw]);
        dre_audit_add($actor_name, 'Alteração de Senha', $current_sess['email']);
        json_response(['ok' => true, 'message' => 'Senha alterada com sucesso.']);
    }
    if ($ep_clean === 'account/sessions/revoke-all' && $method === 'POST') {
        if ($current_sess) {
            dre_sessions_revoke_all($current_sess['email']);
            dre_audit_add($actor_name, 'Revogação de Sessões', $current_sess['email']);
        }
        json_response(['ok' => true, 'message' => 'Todas as sessões foram encerradas.']);
    }

    // 0.05 /api/planning/capacity e /api/planning/overhead
    if ($ep_clean === 'planning/capacity' && $method === 'POST') {
        $input = $get_request_json();
        $m_key = trim((string)($input['month'] ?? date('Y-m')));
        $pid_cap = trim((string)($input['professional_id'] ?? ''));
        $avail_min = max(0, intval($input['available_minutes'] ?? 9600));
        $cap_map = dre_kv_get('planning_capacities_map', []);
        if (!is_array($cap_map)) $cap_map = [];
        if (!isset($cap_map[$m_key]) || !is_array($cap_map[$m_key])) $cap_map[$m_key] = [];
        if ($pid_cap !== '') $cap_map[$m_key][$pid_cap] = $avail_min;
        dre_kv_set('planning_capacities_map', $cap_map);
        json_response(['ok' => true, 'month' => $m_key, 'professional_id' => $pid_cap, 'available_minutes' => $avail_min, 'message' => 'Capacidade mensal registrada com sucesso.']);
    }

    if ($ep_clean === 'planning/overhead' && $method === 'POST') {
        $input = $get_request_json();
        $m_key = trim((string)($input['month'] ?? date('Y-m')));
        $amt_raw = str_replace(',', '.', preg_replace('/[^\d.,-]/', '', (string)($input['amount'] ?? 0)));
        $amt_cents = max(0, intval(round(floatval($amt_raw) * 100)));
        $pools_all = dre_collection_get_all('planning_overhead_pools');
        $new_pool = [
            'id' => 'pool-' . uniqid(),
            'month' => $m_key,
            'label' => trim((string)($input['label'] ?? 'Despesa Indireta')),
            'amount_cents' => $amt_cents,
            'basis' => trim((string)($input['basis'] ?? 'minutes_logged')),
            'source_note' => trim((string)($input['source_note'] ?? '')),
            'created_at' => date('c')
        ];
        array_unshift($pools_all, $new_pool);
        dre_collection_save_all('planning_overhead_pools', $pools_all);
        json_response(['ok' => true, 'pool' => $new_pool, 'message' => 'Despesa indireta adicionada ao rateio.']);
    }

    // 0.06 /api/management/targets, /api/management/contracts/{id}/specialty e catch-all legado
    if ($ep_clean === 'management/targets' && $method === 'POST') {
        $input = $get_request_json();
        $m_key = trim((string)($input['month'] ?? date('Y-m')));
        $rev_val = floatval(str_replace(',', '.', preg_replace('/[^\d.,-]/', '', (string)($input['revenue'] ?? 0))));
        $rev_cents = max(0, intval(round($rev_val * 100)));
        $targets_map = dre_kv_get('management_targets_map', []);
        if (!is_array($targets_map)) $targets_map = [];
        $targets_map[$m_key] = $rev_cents;
        dre_kv_set('management_targets_map', $targets_map);
        json_response(['ok' => true, 'month' => $m_key, 'revenue_cents' => $rev_cents, 'message' => 'Meta financeira atualizada.']);
    }

    if (preg_match('#^management/contracts/([^/]+)/specialty$#', $ep_clean, $m_sp) && $method === 'POST') {
        $ct_id = rawurldecode($m_sp[1]);
        $input = $get_request_json();
        $spec = trim((string)($input['specialty'] ?? ''));
        $specs_map = dre_kv_get('management_specialties_map', []);
        if (!is_array($specs_map)) $specs_map = [];
        if ($spec === '') {
            unset($specs_map[$ct_id]);
        } else {
            $specs_map[$ct_id] = $spec;
        }
        dre_kv_set('management_specialties_map', $specs_map);
        json_response(['ok' => true, 'contract_id' => $ct_id, 'specialty' => $spec, 'message' => 'Especialidade vinculada ao contrato.']);
    }

    if (in_array($ep_clean, ['commercial/stage-report', 'management/overview', 'productivity/logs'])
        || strpos($ep_clean, 'management/') === 0
        || strpos($ep_clean, 'commercial/') === 0) {
        if ($method === 'POST') {
            $input = $get_request_json();
            dre_kv_set($ep_clean, $input);
        }
        json_response(['ok' => true, 'message' => 'Meta financeira atualizada.']);
    }
}

function dre_dispatch_bank_and_close(array $ctx) {
    $ep_clean = $ctx['ep'];
    $method = $ctx['method'];
    $auth_bearer_token = $ctx['token'];

    // 6. Conciliação Bancária Nativa
    if ($ep_clean === 'bank/import' && $method === 'POST') {
        $inserted = 0;
        if (!empty($_FILES['file']['tmp_name'])) {
            $content = file_get_contents($_FILES['file']['tmp_name']);
            $lines = preg_split("/\r\n|\n|\r/", $content);
            $stmts = dre_collection_get_all('bank_statements');
            foreach ($lines as $line) {
                $cols = str_getcsv($line, ';');
                if (count($cols) < 3) $cols = str_getcsv($line, ',');
                if (count($cols) >= 3 && !empty($cols[0]) && stripos($cols[0], 'data') === false) {
                    $raw_amt = trim($cols[2]);
                    if (strpos($raw_amt, ',') !== false) {
                        $raw_amt = str_replace(',', '.', str_replace('.', '', $raw_amt));
                    }
                    $amt = floatval($raw_amt);
                    $stmts[] = [
                        'id' => 'stmt-' . uniqid(),
                        'date' => trim($cols[0]),
                        'description' => trim($cols[1]),
                        'amount' => $amt,
                        'cents' => (int)round($amt * 100),
                        'matched_movement' => false,
                        'matched' => false
                    ];
                    $inserted++;
                }
            }
            dre_collection_save_all('bank_statements', $stmts);
        }
        json_response(['inserted' => max(0, $inserted), 'duplicates_skipped' => 0]);
    }

    if ($ep_clean === 'bank/rows' && $method === 'GET') {
        json_response(dre_collection_get_all('bank_statements'));
    }

    if ($ep_clean === 'bank/suggestions' && $method === 'GET') {
        json_response([]);
    }

    if ($ep_clean === 'bank/match' && $method === 'POST') {
        json_response(['ok' => true, 'message' => 'Movimento conciliado com sucesso.']);
    }

    if ($ep_clean === 'governance/export/entries.csv' && $method === 'GET') {
        $entries = dre_collection_get_all('entries');
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="lancamentos_almeida_braatz_' . date('Ymd_His') . '.csv"');
        $out = fopen('php://output', 'w');
        fputcsv($out, ['ID', 'Data', 'Descrição', 'Área', 'Tipo', 'Valor (R$)', 'Natureza', 'Subcategoria'], ';');
        foreach ($entries as $e) {
            fputcsv($out, [
                $e['id'] ?? '',
                $e['data'] ?? '',
                $e['descricao'] ?? '',
                $e['area'] ?? '',
                $e['tipo'] ?? '',
                number_format(floatval($e['valor'] ?? 0), 2, ',', '.'),
                $e['nature_id'] ?? '',
                $e['subcategory_id'] ?? ''
            ], ';');
        }
        fclose($out);
        exit;
    }

    if ($ep_clean === 'logout' && $method === 'POST') {
        if (!empty($auth_bearer_token)) {
            dre_session_delete($auth_bearer_token);
        }
        json_response(['ok' => true], 200, 0);
    }

    if ($ep_clean === 'finance/close' && $method === 'POST') {
        json_response(['ok' => true, 'closed' => true, 'message' => 'Mês encerrado com sucesso.']);
    }
}
