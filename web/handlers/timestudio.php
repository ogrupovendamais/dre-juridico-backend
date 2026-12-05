<?php
/**
 * Handlers do modulo Time Studio (catalogo, apontamentos sync, heartbeat, radar ao vivo e convites).
 */
function dre_dispatch_timestudio_core(array $ctx) {
    $ep_clean = $ctx['ep'];
    $method = $ctx['method'];
    $body = $ctx['body'];
    $get_request_json = $ctx['get_json'];
    $current_sess = $ctx['sess'];

    // 3. /api/timestudio/me Nativo
    if ($ep_clean === 'timestudio/me') {
        $contracts = dre_collection_get_all('contracts');
        $custom_stages = dre_collection_get_all('contract_stages');
        $stages_by_ct = [];
        foreach ($custom_stages as $contract_stage) {
            $cid_s = (string)($contract_stage['contract_id'] ?? '');
            if ($cid_s !== '') $stages_by_ct[$cid_s][] = $contract_stage;
        }
        foreach ($contracts as &$ct_item) {
            $cid_s = (string)($ct_item['id'] ?? '');
            $existing_st = is_array($ct_item['stages'] ?? null) ? $ct_item['stages'] : [];
            if (!empty($stages_by_ct[$cid_s])) {
                $ct_item['stages'] = array_merge($existing_st, $stages_by_ct[$cid_s]);
            }
        }
        unset($ct_item);
        $custom_activities = dre_collection_get_all('activity_types');
        $sess_email = strtolower(trim((string)($current_sess['email'] ?? '')));
        $sess_name = trim((string)($current_sess['name'] ?? ''));
        $sess_name_norm = function_exists('mb_strtolower') ? mb_strtolower($sess_name, 'UTF-8') : strtolower($sess_name);
        $pros_all = dre_collection_get_all('professionals');
        $matched_pro = null;
        foreach ($pros_all as $pr) {
            $pr_em = strtolower(trim((string)($pr['email'] ?? '')));
            $pr_nm = trim((string)($pr['name'] ?? ''));
            $pr_nm_norm = function_exists('mb_strtolower') ? mb_strtolower($pr_nm, 'UTF-8') : strtolower($pr_nm);
            if (($sess_email !== '' && $pr_em === $sess_email) || ($sess_name_norm !== '' && $pr_nm_norm === $sess_name_norm)) {
                $matched_pro = $pr;
                break;
            }
        }
        if (!$matched_pro && $sess_email !== '') {
            $invs = dre_collection_get_all('timestudio_invites');
            foreach ($invs as $inv) {
                if (strtolower(trim((string)($inv['email'] ?? ''))) === $sess_email && !empty($inv['professional_id'])) {
                    foreach ($pros_all as $pr) {
                        if (($pr['id'] ?? '') === $inv['professional_id']) { $matched_pro = $pr; break 2; }
                    }
                }
            }
        }
        $resolved_id = $matched_pro['id'] ?? ($sess_email !== '' ? ('em_' . md5($sess_email)) : 'pro-01');
        json_response([
            'is_admin' => (($current_sess['role'] ?? '') === 'admin'),
            'professional' => [
                'id' => $resolved_id,
                'name' => $matched_pro['name'] ?? ($sess_name !== '' ? $sess_name : 'Advogado(a)'),
                'email' => $sess_email,
                'role' => $matched_pro['role'] ?? 'Associado(a)',
                'office_id' => 'banca-ativa',
                'office_name' => $current_sess['office'] ?? 'Venda+ Tech Advocacia'
            ],
            'contracts' => $contracts,
            'activity_types' => $custom_activities
        ]);
    }

    // 3.1 POST /api/timestudio/stages e GET/POST /api/timestudio/activities
    if ($ep_clean === 'timestudio/stages' && $method === 'POST') {
        $input = $get_request_json();
        $cid = trim((string)($input['contract_id'] ?? ''));
        $name = trim((string)($input['stage_name'] ?? ($input['name'] ?? '')));
        $planned = max(0.0, floatval($input['planned_hours'] ?? 0));
        if ($cid === '' || $name === '') {
            json_response(['detail' => 'Informe o contrato e o nome da etapa processual.'], 422);
        }
        $stages = dre_collection_get_all('contract_stages');
        $ct_count = 0;
        foreach ($stages as $s) {
            if ((string)($s['contract_id'] ?? '') === $cid) $ct_count++;
        }
        $new_st = [
            'id' => 'stg-' . uniqid(),
            'contract_id' => $cid,
            'stage_name' => $name,
            'name' => $name,
            'stage_order' => $ct_count + 1,
            'planned_hours' => $planned,
            'created_at' => date('Y-m-d H:i:s')
        ];
        $stages[] = $new_st;
        dre_collection_save_all('contract_stages', $stages);
        json_response($new_st, 201);
    }

    if ($ep_clean === 'timestudio/activities' && $method === 'GET') {
        json_response(dre_collection_get_all('activity_types'));
    }

    if ($ep_clean === 'timestudio/activities' && $method === 'POST') {
        $input = $get_request_json();
        $name = trim((string)($input['name'] ?? ''));
        if ($name === '') {
            json_response(['detail' => 'Informe o nome do tipo de atividade.'], 422);
        }
        $acts = dre_collection_get_all('activity_types');
        foreach ($acts as $a) {
            if (strcasecmp(trim((string)($a['name'] ?? '')), $name) === 0) {
                json_response($a);
            }
        }
        $new_act = ['id' => 'act-' . uniqid(), 'name' => $name, 'created_at' => date('Y-m-d H:i:s')];
        $acts[] = $new_act;
        dre_collection_save_all('activity_types', $acts);
        json_response($new_act, 201);
    }

    // 4. /api/timestudio/entries Nativo
    if ($ep_clean === 'timestudio/entries') {
        $worklogs = dre_collection_get_all('worklogs');
        $entries_out = [];
        foreach ($worklogs as $wl) {
            $entries_out[] = [
                'id' => $wl['id'] ?? uniqid(),
                'contract_id' => $wl['contract_id'] ?? '',
                'contract_label' => $wl['contract_label'] ?? 'Contrato',
                'stage_name' => 'Fase Processual',
                'activity_type' => 'Atuação Jurídica',
                'work_date' => $wl['date'] ?? date('Y-m-d'),
                'minutes' => intval($wl['minutes'] ?? 60),
                'status' => 'APPROVED',
                'description' => $wl['description'] ?? ''
            ];
        }
        json_response($entries_out);
    }

    // 5. /api/timestudio/entries/sync Nativo
    if ($ep_clean === 'timestudio/entries/sync' && $method === 'POST') {
        $batch = json_decode($body, true) ?: [];
        $synced = [];
        $cur_logs = dre_collection_get_all('worklogs');

        if (!empty($batch['entries']) && is_array($batch['entries'])) {
            $by_idem = [];
            foreach ($cur_logs as $existing_wl) {
                $ek = trim((string)($existing_wl['idempotency_key'] ?? ''));
                if ($ek !== '') $by_idem[$ek] = $existing_wl['id'] ?? '';
            }
            $changed = false;
            foreach ($batch['entries'] as $entry) {
                $idem = trim((string)($entry['idempotency_key'] ?? ''));
                if ($idem !== '' && isset($by_idem[$idem])) {
                    $synced[] = [
                        'idempotency_key' => $idem,
                        'id' => $by_idem[$idem],
                        'status' => 'APPROVED'
                    ];
                    continue;
                }
                $new_wl = [
                    'id' => 'wl-' . uniqid(),
                    'idempotency_key' => $idem,
                    'professional_id' => $entry['professional_id'] ?? 'pro-01',
                    'professional_name' => $current_sess['name'] ?? 'Dra. Danielle Braatz',
                    'contract_id' => $entry['contract_id'] ?? 'ct-001',
                    'contract_label' => 'Contrato #' . ($entry['contract_id'] ?? 'ct-001'),
                    'stage_id' => $entry['stage_id'] ?? 'stg_1',
                    'date' => $entry['work_date'] ?? date('Y-m-d'),
                    'minutes' => max(0, intval($entry['minutes'] ?? 60)),
                    'description' => $entry['description'] ?? 'Apontamento Time Studio',
                    'created_at' => date('Y-m-d H:i:s')
                ];
                array_unshift($cur_logs, $new_wl);
                if ($idem !== '') $by_idem[$idem] = $new_wl['id'];
                $changed = true;
                $synced[] = [
                    'idempotency_key' => $idem !== '' ? $idem : uniqid(),
                    'id' => $new_wl['id'],
                    'status' => 'APPROVED'
                ];
            }
            if ($changed) dre_collection_save_all('worklogs', $cur_logs);
        }
        json_response(['synced' => $synced, 'count' => count($synced)]);
    }
}

function dre_dispatch_timestudio_team(array $ctx) {
    $ep_clean = $ctx['ep'];
    $method = $ctx['method'];
    $get_request_json = $ctx['get_json'];
    $current_sess = $ctx['sess'];

    if ($ep_clean === 'timestudio/approvals' || strpos($ep_clean, 'timestudio/approvals') === 0) {
        $all_logs = dre_collection_get_all('worklogs');
        $pros_all = dre_collection_get_all('professionals');
        $cts_all = dre_collection_get_all('contracts');
        $pro_map = [];
        foreach ($pros_all as $pr) {
            $pro_map[(string)($pr['id'] ?? $pr['professional_id'] ?? '')] = $pr;
        }
        $ct_map = [];
        foreach ($cts_all as $ct) {
            $ct_map[(string)($ct['id'] ?? '')] = $ct;
        }
        $out_logs = [];
        foreach ($all_logs as $wl) {
            $pid = (string)($wl['professional_id'] ?? '');
            $cid = (string)($wl['contract_id'] ?? '');
            $pr = $pro_map[$pid] ?? null;
            $ct = $ct_map[$cid] ?? null;
            $mins = max(0, intval($wl['minutes'] ?? 0));
            $hourly_c = $pr ? intval($pr['hourly_cost_cents'] ?? 0) : intval($wl['hourly_cost_cents'] ?? 0);
            $cost_c = isset($wl['cost_cents']) && intval($wl['cost_cents']) > 0
                ? intval($wl['cost_cents'])
                : intval(round(($mins / 60.0) * $hourly_c));
            $wdate = (string)($wl['work_date'] ?? ($wl['date'] ?? date('Y-m-d')));
            $out_logs[] = [
                'id' => (string)($wl['id'] ?? ''),
                'work_date' => $wdate,
                'professional_id' => $pid,
                'professional_name' => (string)($wl['professional_name'] ?? ($pr['name'] ?? 'Profissional')),
                'contract_id' => $cid,
                'contract_label' => (string)($wl['contract_label'] ?? ($ct['label'] ?? ($ct['name'] ?? 'Contrato'))),
                'stage_id' => $wl['stage_id'] ?? null,
                'activity_type' => (string)($wl['activity_type'] ?? ''),
                'description' => (string)($wl['description'] ?? ''),
                'minutes' => $mins,
                'cost_cents' => $cost_c,
                'status' => (string)($wl['status'] ?? 'approved'),
                'created_at' => (string)($wl['created_at'] ?? $wdate)
            ];
        }
        usort($out_logs, function($a, $b) {
            $cmp = strcmp($b['work_date'], $a['work_date']);
            return $cmp !== 0 ? $cmp : strcmp($b['created_at'], $a['created_at']);
        });
        json_response($out_logs);
    }

    // 0.7 /api/timestudio/heartbeat e /api/timestudio/live
    if ($ep_clean === 'timestudio/heartbeat' && $method === 'POST') {
        $input = $get_request_json();
        $server_now_ms = (int)round(microtime(true) * 1000);
        $pro_id = trim((string)($input['professional_id'] ?? ''));
        $pro_email = strtolower(trim((string)($input['professional_email'] ?? ($current_sess['email'] ?? ''))));
        $pro_name = trim((string)($input['professional_name'] ?? ($current_sess['name'] ?? 'Advogado(a)')));
        $pro_name_norm = function_exists('mb_strtolower') ? mb_strtolower($pro_name, 'UTF-8') : strtolower($pro_name);
        $pro_role = trim((string)($input['role'] ?? ''));

        $pros_all = dre_collection_get_all('professionals');
        $matched_pro = null;
        foreach ($pros_all as $pr) {
            $pr_id = (string)($pr['id'] ?? $pr['professional_id'] ?? '');
            $pr_em = strtolower(trim((string)($pr['email'] ?? '')));
            $pr_nm = trim((string)($pr['name'] ?? ''));
            $pr_nm_norm = function_exists('mb_strtolower') ? mb_strtolower($pr_nm, 'UTF-8') : strtolower($pr_nm);
            if (($pro_id !== '' && $pro_id !== 'pro-01' && $pr_id === $pro_id)
                || ($pro_email !== '' && $pr_em === $pro_email)
                || ($pro_name_norm !== '' && $pr_nm_norm === $pro_name_norm)) {
                $matched_pro = $pr;
                break;
            }
        }
        if ($matched_pro) {
            $pro_id = (string)($matched_pro['id'] ?? $matched_pro['professional_id'] ?? $pro_id);
            if ($pro_role === '' || $pro_role === 'Associado(a)') {
                $pro_role = trim((string)($matched_pro['role'] ?? $pro_role));
            }
        }

        if (empty($pro_id) || $pro_id === 'pro-01') {
            $pro_id = !empty($pro_email) ? ('em_' . md5($pro_email)) : ('pro_' . md5($pro_name_norm));
        }

        $state = strtolower(trim((string)($input['state'] ?? 'stopped')));
        if (!in_array($state, ['running', 'paused', 'stopped'], true)) {
            $state = 'stopped';
        }

        $client_now_ms = isset($input['client_now_ms']) ? (float)$input['client_now_ms'] : 0;
        $started_at_ms = isset($input['started_at_ms']) ? (float)$input['started_at_ms'] : 0;
        if ($state === 'running' && $started_at_ms > 0 && $client_now_ms > 0) {
            $offset = $server_now_ms - $client_now_ms;
            $started_at_ms = round($started_at_ms + $offset);
        } elseif ($state !== 'running') {
            $started_at_ms = 0;
        }

        $acc_ms = ($state === 'stopped') ? 0 : max(0, (int)round((float)($input['accumulated_ms'] ?? 0)));

        $timers = dre_collection_get_all('active_timers');
        $record = [
            'id' => $pro_id,
            'professional_id' => $pro_id,
            'professional_name' => $pro_name,
            'professional_email' => $pro_email,
            'role' => $pro_role !== '' ? $pro_role : 'Associado(a)',
            'state' => $state,
            'contract_id' => (string)($input['contract_id'] ?? ''),
            'contract_label' => trim((string)($input['contract_label'] ?? '')),
            'stage_id' => $input['stage_id'] ?? null,
            'activity_type' => trim((string)($input['activity_type'] ?? '')),
            'description' => trim((string)($input['description'] ?? '')),
            'started_at_ms' => (int)$started_at_ms,
            'accumulated_ms' => $acc_ms,
            'updated_at_ms' => $server_now_ms,
            'updated_at' => date('Y-m-d H:i:s'),
        ];

        $clean_timers = [$record];
        foreach ($timers as $t) {
            $t_id = (string)($t['professional_id'] ?? $t['id'] ?? '');
            $t_em = strtolower(trim((string)($t['professional_email'] ?? '')));
            $t_nm = trim((string)($t['professional_name'] ?? ''));
            $t_nm_norm = function_exists('mb_strtolower') ? mb_strtolower($t_nm, 'UTF-8') : strtolower($t_nm);
            if ($t_id === $pro_id
                || ($pro_email !== '' && $t_em === $pro_email)
                || ($pro_name_norm !== '' && $t_nm_norm === $pro_name_norm)) {
                continue;
            }
            $clean_timers[] = $t;
        }
        dre_collection_save_all('active_timers', $clean_timers);

        json_response(['ok' => true, 'server_now_ms' => $server_now_ms, 'timer' => $record]);
    }

    if ($ep_clean === 'timestudio/live' && $method === 'GET') {
        $server_now_ms = (int)round(microtime(true) * 1000);
        $timers = dre_collection_get_all('active_timers');
        $pros = dre_collection_get_all('professionals');

        $pros_by_id = [];
        $pros_by_email = [];
        $pros_by_name = [];
        foreach ($pros as $p) {
            $pid_p = (string)($p['id'] ?? $p['professional_id'] ?? '');
            $em_p = strtolower(trim((string)($p['email'] ?? '')));
            $nm_p = trim((string)($p['name'] ?? ''));
            $nm_p_norm = function_exists('mb_strtolower') ? mb_strtolower($nm_p, 'UTF-8') : strtolower($nm_p);
            if ($pid_p !== '') $pros_by_id[$pid_p] = $p;
            if ($em_p !== '') $pros_by_email[$em_p] = $p;
            if ($nm_p_norm !== '') $pros_by_name[$nm_p_norm] = $p;
        }

        $merged = [];
        $seen_ids = [];
        $seen_emails = [];
        $seen_names = [];
        foreach ($timers as $t) {
            $pid = (string)($t['professional_id'] ?? $t['id'] ?? '');
            $em = strtolower(trim((string)($t['professional_email'] ?? '')));
            $nm = trim((string)($t['professional_name'] ?? ''));
            $nm_norm = function_exists('mb_strtolower') ? mb_strtolower($nm, 'UTF-8') : strtolower($nm);
            if ($pid === '' && $em === '' && $nm_norm === '') continue;
            if (($pid !== '' && isset($seen_ids[$pid])) || ($em !== '' && isset($seen_emails[$em])) || ($nm_norm !== '' && isset($seen_names[$nm_norm]))) continue;
            $match = ($pid !== '' && isset($pros_by_id[$pid])) ? $pros_by_id[$pid]
                   : (($em !== '' && isset($pros_by_email[$em])) ? $pros_by_email[$em]
                   : (($nm_norm !== '' && isset($pros_by_name[$nm_norm])) ? $pros_by_name[$nm_norm] : null));
            if ($match) {
                $canon_id = (string)($match['id'] ?? $match['professional_id'] ?? $pid);
                if ($canon_id !== '') { $pid = $canon_id; $t['id'] = $canon_id; $t['professional_id'] = $canon_id; }
                if ((empty($t['role']) || $t['role'] === 'Associado(a)') && !empty($match['role'])) {
                    $t['role'] = $match['role'];
                }
            }
            if ($pid !== '') $seen_ids[$pid] = true;
            if ($em !== '') $seen_emails[$em] = true;
            if ($nm_norm !== '') $seen_names[$nm_norm] = true;
            $merged[] = $t;
        }
        foreach ($pros as $p) {
            $pid = (string)($p['id'] ?? $p['professional_id'] ?? '');
            $em = strtolower(trim((string)($p['email'] ?? '')));
            $nm = trim((string)($p['name'] ?? ''));
            $nm_norm = function_exists('mb_strtolower') ? mb_strtolower($nm, 'UTF-8') : strtolower($nm);
            if ($pid === '' && $em === '' && $nm_norm === '') continue;
            if (($pid !== '' && isset($seen_ids[$pid])) || ($em !== '' && isset($seen_emails[$em])) || ($nm_norm !== '' && isset($seen_names[$nm_norm]))) continue;
            if ($pid !== '') $seen_ids[$pid] = true;
            if ($em !== '') $seen_emails[$em] = true;
            if ($nm_norm !== '') $seen_names[$nm_norm] = true;
            $merged[] = [
                'id' => $pid,
                'professional_id' => $pid,
                'professional_name' => $p['name'] ?? 'Advogado(a)',
                'professional_email' => $p['email'] ?? '',
                'role' => $p['role'] ?? 'Associado(a)',
                'state' => 'offline',
                'contract_id' => '',
                'contract_label' => '',
                'activity_type' => '',
                'description' => '',
                'started_at_ms' => 0,
                'accumulated_ms' => 0,
                'updated_at_ms' => 0,
            ];
        }

        $order_map = ['running' => 0, 'paused' => 1, 'stopped' => 2, 'offline' => 3];
        usort($merged, function($a, $b) use ($order_map) {
            $oa = $order_map[$a['state'] ?? 'offline'] ?? 3;
            $ob = $order_map[$b['state'] ?? 'offline'] ?? 3;
            if ($oa !== $ob) return $oa <=> $ob;
            return ($b['updated_at_ms'] ?? 0) <=> ($a['updated_at_ms'] ?? 0);
        });

        json_response([
            'server_now_ms' => $server_now_ms,
            'timers' => $merged,
        ]);
    }

    // 1. POST /api/timestudio/invites
    if ($ep_clean === 'timestudio/invites' && $method === 'POST') {
        $input = $get_request_json();
        $prof_id = trim($input['professional_id'] ?? '');
        $email = trim($input['email'] ?? '');

        $prof_name = 'Advogado(a)';
        $pros_list = dre_collection_get_all('professionals');
        foreach ($pros_list as $p) {
            if (($p['id'] ?? '') === $prof_id || ($p['professional_id'] ?? '') === $prof_id) {
                $prof_name = $p['name'];
                break;
            }
        }

        $token = bin2hex(random_bytes(16));
        $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
        $host = $_SERVER['HTTP_HOST'] ?? 'dre.grupovendamaistech.cloud';
        $invite_path = '/timestudio/?invite=' . $token;
        $full_invite_url = $scheme . '://' . $host . $invite_path;

        $new_invite = [
            'id' => 'inv-' . uniqid(),
            'token' => $token,
            'professional_id' => $prof_id,
            'professional_name' => $prof_name,
            'email' => $email,
            'status' => 'ATIVO',
            'invite_url' => $invite_path,
            'created_at' => date('Y-m-d H:i:s'),
            'expires_at' => date('Y-m-d H:i:s', time() + 7 * 86400)
        ];

        $invites = dre_collection_get_all('timestudio_invites');
        array_unshift($invites, $new_invite);
        dre_collection_save_all('timestudio_invites', $invites);

        $office_name = trim((string)($current_sess['office'] ?? $current_sess['company_name'] ?? 'DRE Jurídico'));
        $safe_name = htmlspecialchars($prof_name, ENT_QUOTES, 'UTF-8');
        $safe_office = htmlspecialchars($office_name, ENT_QUOTES, 'UTF-8');
        $safe_url = htmlspecialchars($full_invite_url, ENT_QUOTES, 'UTF-8');
        $html_body = "<!DOCTYPE html><html><body style=\"font-family:Arial,sans-serif;color:#1e293b;line-height:1.6;\">"
            . "<div style=\"max-width:560px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;\">"
            . "<h2 style=\"color:#010E38;margin-top:0;\">Convite para o Time Studio</h2>"
            . "<p>Olá, <strong>{$safe_name}</strong>!</p>"
            . "<p>Você recebeu um convite de <strong>{$safe_office}</strong> para acessar o <strong>Time Studio PWA</strong> e registrar seus apontamentos de horas e atividades.</p>"
            . "<p style=\"margin:22px 0;\"><a href=\"{$safe_url}\" style=\"background:#010E38;color:#ffffff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block;\">Acessar Time Studio</a></p>"
            . "<p style=\"font-size:12px;color:#64748b;\">Se o botão não abrir, copie e cole este link no navegador:<br>{$safe_url}</p>"
            . "<p style=\"font-size:12px;color:#64748b;\">Este link é de uso único e válido por 7 dias.</p>"
            . "</div></body></html>";
        $mail_res = dre_send_transactional_email($email, "Convite de Acesso ao Time Studio · {$office_name}", $html_body, trim((string)($current_sess['email'] ?? '')));

        $new_invite['email_sent'] = (bool)$mail_res['sent'];
        $new_invite['email_method'] = $mail_res['method'];
        $new_invite['email_error'] = $mail_res['error'];
        $new_invite['email_status'] = $mail_res['sent'] ? 'sent' : 'manual_required';

        json_response($new_invite, 201);
    }

    // 1.1 GET/POST /api/timestudio/mail-config
    if ($ep_clean === 'timestudio/mail-config' && $method === 'GET') {
        $saved_mail_list = dre_collection_get_all('mail_settings');
        $s = is_array($saved_mail_list[0] ?? null) ? $saved_mail_list[0] : [];
        json_response([
            'has_resend' => !empty($s['resend_api_key']),
            'resend_hint' => !empty($s['resend_api_key']) ? (substr($s['resend_api_key'], 0, 5) . '...' . substr($s['resend_api_key'], -4)) : '',
            'smtp_host' => $s['smtp_host'] ?? '',
            'smtp_port' => (int)($s['smtp_port'] ?? 465),
            'smtp_user' => $s['smtp_user'] ?? '',
            'has_smtp_pass' => !empty($s['smtp_pass']),
            'from_email' => $s['from_email'] ?? '',
            'from_name' => $s['from_name'] ?? 'DRE Jurídico',
        ]);
    }
    if ($ep_clean === 'timestudio/mail-config' && $method === 'POST') {
        $input = $get_request_json();
        $saved_mail_list = dre_collection_get_all('mail_settings');
        $prev = is_array($saved_mail_list[0] ?? null) ? $saved_mail_list[0] : [];
        $rec = [
            'id' => 'mail_default',
            'resend_api_key' => array_key_exists('resend_api_key', $input) && trim((string)$input['resend_api_key']) !== '' ? trim((string)$input['resend_api_key']) : ($prev['resend_api_key'] ?? ''),
            'smtp_host' => trim((string)($input['smtp_host'] ?? ($prev['smtp_host'] ?? ''))),
            'smtp_port' => (int)($input['smtp_port'] ?? ($prev['smtp_port'] ?? 465)),
            'smtp_user' => trim((string)($input['smtp_user'] ?? ($prev['smtp_user'] ?? ''))),
            'smtp_pass' => array_key_exists('smtp_pass', $input) && (string)$input['smtp_pass'] !== '' ? (string)$input['smtp_pass'] : ($prev['smtp_pass'] ?? ''),
            'from_email' => trim((string)($input['from_email'] ?? ($prev['from_email'] ?? ''))),
            'from_name' => trim((string)($input['from_name'] ?? ($prev['from_name'] ?? 'DRE Jurídico'))),
            'updated_at' => date('Y-m-d H:i:s'),
        ];
        if (!empty($input['clear_resend'])) $rec['resend_api_key'] = '';
        dre_collection_save_all('mail_settings', [$rec]);
        json_response(['ok' => true, 'has_resend' => !empty($rec['resend_api_key']), 'has_smtp' => (!empty($rec['smtp_host']) && !empty($rec['smtp_user']))]);
    }

    // 1.2 GET /api/timestudio/invite/verify e POST /api/timestudio/invite/accept
    if ($ep_clean === 'timestudio/invite/verify' && $method === 'GET') {
        $tok = trim((string)($_GET['token'] ?? ''));
        $invites = dre_collection_get_all('timestudio_invites');
        $found = null;
        foreach ($invites as $inv) {
            if (($inv['token'] ?? '') === $tok && $tok !== '') { $found = $inv; break; }
        }
        if (!$found) {
            json_response(['detail' => 'Convite não encontrado.'], 404);
        }
        if (($found['status'] ?? '') === 'USADO') {
            json_response(['detail' => 'Este convite já foi utilizado.'], 410);
        }
        if (!empty($found['expires_at']) && strtotime($found['expires_at']) < time()) {
            json_response(['detail' => 'Este convite expirou. Solicite um novo link.'], 410);
        }
        json_response([
            'professional_name' => $found['professional_name'] ?? 'Advogado(a)',
            'office_name' => 'Banca Jurídica · DRE Jurídico',
            'email' => $found['email'] ?? ''
        ]);
    }

    if ($ep_clean === 'timestudio/invite/accept' && $method === 'POST') {
        $input = $get_request_json();
        $tok = trim((string)($input['token'] ?? ''));
        $pwd = (string)($input['password'] ?? '');
        if (strlen($pwd) < 6) {
            json_response(['detail' => 'A senha deve ter no mínimo 6 caracteres.'], 422);
        }
        $invites = dre_collection_get_all('timestudio_invites');
        $idx = -1;
        foreach ($invites as $i => $inv) {
            if (($inv['token'] ?? '') === $tok && $tok !== '') { $idx = $i; break; }
        }
        if ($idx < 0 || ($invites[$idx]['status'] ?? '') === 'USADO' || (!empty($invites[$idx]['expires_at']) && strtotime($invites[$idx]['expires_at']) < time())) {
            json_response(['detail' => 'Convite inválido, já utilizado ou expirado.'], 400);
        }
        $inv = $invites[$idx];
        $u = dre_user_upsert([
            'email' => strtolower(trim((string)$inv['email'])),
            'name' => $inv['professional_name'] ?? 'Advogado(a)',
            'office_name' => $inv['office_name'] ?? 'Venda+ Tech Advocacia',
            'password' => $pwd,
            'role' => 'editor',
            'title' => 'Associado(a)',
        ]);
        if (!$u) {
            json_response(['detail' => 'Erro ao criar usuário do associado.'], 500);
        }
        $sess_token = dre_session_create($u, 28800);
        $inv_pro_id = (string)($inv['professional_id'] ?? '');
        $inv_email = strtolower(trim((string)($inv['email'] ?? '')));
        if ($inv_pro_id !== '' && $inv_email !== '') {
            $pros_list = dre_collection_get_all('professionals');
            $changed_pro = false;
            foreach ($pros_list as &$pr_item) {
                if (($pr_item['id'] ?? '') === $inv_pro_id || ($pr_item['professional_id'] ?? '') === $inv_pro_id) {
                    $pr_item['email'] = $inv_email;
                    $changed_pro = true;
                    break;
                }
            }
            if ($changed_pro) dre_collection_save_all('professionals', $pros_list);
        }
        $invites[$idx]['status'] = 'USADO';
        $invites[$idx]['used_at'] = date('Y-m-d H:i:s');
        dre_collection_save_all('timestudio_invites', $invites);
        json_response([
            'token' => $sess_token,
            'professional' => [
                'id' => $inv['professional_id'] ?? $u['id'],
                'name' => $u['name'],
                'email' => $u['email'],
                'role' => $u['role']
            ]
        ]);
    }

    // 2. GET /api/timestudio/invites
    if ($ep_clean === 'timestudio/invites' && $method === 'GET') {
        $invites = dre_collection_get_all('timestudio_invites');
        $clean_invites = [];
        $now_ts = time();
        foreach ($invites as $inv) {
            if (stripos($inv['professional_name'] ?? '', 'Camila') === false && stripos($inv['email'] ?? '', 'camila') === false) {
                $invite_status = $inv['status'] ?? 'ATIVO';
                if ($invite_status === 'PENDING') $invite_status = 'ATIVO';
                if ($invite_status === 'ATIVO' && !empty($inv['expires_at']) && strtotime($inv['expires_at']) < $now_ts) {
                    $invite_status = 'EXPIRADO';
                }
                $inv['status'] = $invite_status;
                $clean_invites[] = $inv;
            }
        }
        json_response($clean_invites);
    }

    // 2.1 DELETE /api/timestudio/invites/{id}
    if (preg_match('#^timestudio/invites/([^/]+)$#', $ep_clean, $m) && $method === 'DELETE') {
        $inv_id = $m[1];
        $invites = dre_collection_get_all('timestudio_invites');
        $filtered = [];
        foreach ($invites as $inv) {
            if (($inv['id'] ?? '') !== $inv_id && ($inv['token'] ?? '') !== $inv_id) {
                $filtered[] = $inv;
            }
        }
        dre_collection_save_all('timestudio_invites', $filtered);
        json_response(['ok' => true, 'deleted_id' => $inv_id]);
    }
}
