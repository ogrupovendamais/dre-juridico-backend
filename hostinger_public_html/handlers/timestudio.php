<?php
/**
 * Handlers do modulo Time Studio (catalogo, apontamentos sync, heartbeat, radar ao vivo e convites).
 */

function dre_ts_norm_lower($str) {
    $s = trim((string)$str);
    return function_exists('mb_strtolower') ? mb_strtolower($s, 'UTF-8') : strtolower($s);
}

function dre_build_timestudio_invite_email_html($prof_name, $office_name, $full_invite_url) {
    $safe_name = htmlspecialchars((string)$prof_name, ENT_QUOTES, 'UTF-8');
    $safe_office = htmlspecialchars((string)$office_name, ENT_QUOTES, 'UTF-8');
    $safe_url = htmlspecialchars((string)$full_invite_url, ENT_QUOTES, 'UTF-8');
    return "<!DOCTYPE html><html><body style=\"font-family:Arial,sans-serif;color:#1e293b;line-height:1.6;\">"
        . "<div style=\"max-width:560px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;\">"
        . "<h2 style=\"color:#010E38;margin-top:0;\">Convite para o Time Studio</h2>"
        . "<p>Olá, <strong>{$safe_name}</strong>!</p>"
        . "<p>Você recebeu um convite de <strong>{$safe_office}</strong> para acessar o <strong>Time Studio PWA</strong> e registrar seus apontamentos de horas e atividades.</p>"
        . "<p style=\"margin:22px 0;\"><a href=\"{$safe_url}\" style=\"background:#010E38;color:#ffffff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block;\">Acessar Time Studio</a></p>"
        . "<p style=\"font-size:12px;color:#64748b;\">Se o botão não abrir, copie e cole este link no navegador:<br>{$safe_url}</p>"
        . "<p style=\"font-size:12px;color:#64748b;\">Este link é de uso único e válido por 7 dias.</p>"
        . "</div></body></html>";
}

function dre_handle_timestudio_me($current_sess) {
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
    $sess_name_norm = dre_ts_norm_lower($sess_name);
    $pros_all = dre_collection_get_all('professionals');
    $matched_pro = null;
    foreach ($pros_all as $pr) {
        $pr_em = strtolower(trim((string)($pr['email'] ?? '')));
        $pr_nm_norm = dre_ts_norm_lower($pr['name'] ?? '');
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

function dre_handle_timestudio_catalog_routes($ep_clean, $method, $get_request_json) {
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
}

function dre_resolve_ts_stage_name($stage_id, $fallback = '') {
    static $std_map = [
        'std:peticao_inicial' => 'Petição Inicial & Tutela de Urgência',
        'std:contestacao_replica' => 'Contestação / Réplica',
        'std:audiencia_instrucao' => 'Audiência Una / Instrução e Julgamento',
        'std:razoes_finais_sentenca' => 'Razões Finais & Sentença',
        'std:recurso_ordinario' => 'Recurso Ordinário (TRT / TJ)',
        'std:execucao_cumprimento' => 'Execução / Cumprimento de Sentença'
    ];
    $sid = trim((string)$stage_id);
    if ($sid !== '' && isset($std_map[$sid])) return $std_map[$sid];
    return trim((string)$fallback) !== '' ? trim((string)$fallback) : 'Fase Processual';
}

function dre_handle_timestudio_entries_routes($ep_clean, $method, $body, $current_sess) {
    if ($ep_clean === 'timestudio/entries') {
        $worklogs = dre_collection_get_all('worklogs');
        $cts_all = dre_collection_get_all('contracts');
        $ct_map = [];
        foreach ($cts_all as $ct) {
            $ct_map[(string)($ct['id'] ?? '')] = $ct;
        }
        $entries_out = [];
        foreach ($worklogs as $wl) {
            $cid = (string)($wl['contract_id'] ?? '');
            $ct = $ct_map[$cid] ?? null;
            $raw_lbl = trim((string)($wl['contract_label'] ?? ''));
            $resolved_lbl = ($ct && (!empty($ct['label']) || !empty($ct['name'])))
                ? (string)($ct['label'] ?? $ct['name'])
                : ($raw_lbl !== '' ? $raw_lbl : 'Contrato');
            $st_up = strtoupper(trim((string)($wl['status'] ?? 'APPROVED')));
            if ($st_up === 'PENDENTE') $st_up = 'PENDING';
            elseif ($st_up === 'APROVADO') $st_up = 'APPROVED';
            elseif ($st_up === 'REJEITADO') $st_up = 'REJECTED';
            elseif (!in_array($st_up, ['PENDING', 'APPROVED', 'REJECTED'], true)) $st_up = 'APPROVED';
            $entries_out[] = [
                'id' => $wl['id'] ?? uniqid(),
                'contract_id' => $cid,
                'contract_label' => $resolved_lbl,
                'stage_name' => dre_resolve_ts_stage_name($wl['stage_id'] ?? '', $wl['stage_name'] ?? ''),
                'activity_type' => (string)($wl['activity_type'] ?? 'Atuação Jurídica'),
                'work_date' => $wl['work_date'] ?? ($wl['date'] ?? date('Y-m-d')),
                'minutes' => intval($wl['minutes'] ?? 60),
                'status' => $st_up,
                'rejection_reason' => (string)($wl['rejection_reason'] ?? ''),
                'description' => $wl['description'] ?? ''
            ];
        }
        json_response($entries_out);
    }

    if ($ep_clean === 'timestudio/entries/sync' && $method === 'POST') {
        $batch = json_decode($body, true) ?: [];
        $synced = [];
        $cur_logs = dre_collection_get_all('worklogs');
        $pros_all = dre_collection_get_all('professionals');
        $cts_all = dre_collection_get_all('contracts');
        $pro_by_id = [];
        $pro_by_name = [];
        foreach ($pros_all as $pr) {
            $pk = (string)($pr['id'] ?? $pr['professional_id'] ?? '');
            $pn = function_exists('mb_strtolower') ? mb_strtolower(trim((string)($pr['name'] ?? '')), 'UTF-8') : strtolower(trim((string)($pr['name'] ?? '')));
            if ($pk !== '') $pro_by_id[$pk] = $pr;
            if ($pn !== '') $pro_by_name[$pn] = $pr;
        }
        $ct_map = [];
        foreach ($cts_all as $ct) {
            $ct_map[(string)($ct['id'] ?? '')] = $ct;
        }

        if (!empty($batch['entries']) && is_array($batch['entries'])) {
            $by_idem = [];
            foreach ($cur_logs as $existing_wl) {
                $ek = trim((string)($existing_wl['idempotency_key'] ?? ''));
                if ($ek !== '') $by_idem[$ek] = $existing_wl;
            }
            $changed = false;
            foreach ($batch['entries'] as $entry) {
                $idem = trim((string)($entry['idempotency_key'] ?? ''));
                if ($idem !== '' && isset($by_idem[$idem])) {
                    $ex = $by_idem[$idem];
                    $synced[] = [
                        'idempotency_key' => $idem,
                        'id' => $ex['id'] ?? '',
                        'status' => strtoupper(trim((string)($ex['status'] ?? 'PENDING')))
                    ];
                    continue;
                }
                $entry_pid = trim((string)($entry['professional_id'] ?? ($current_sess['professional_id'] ?? ($current_sess['id'] ?? ''))));
                $entry_pname = trim((string)($entry['professional_name'] ?? ($current_sess['name'] ?? 'Profissional')));
                $pname_low = function_exists('mb_strtolower') ? mb_strtolower($entry_pname, 'UTF-8') : strtolower($entry_pname);
                $matched_pro = ($entry_pid !== '' && isset($pro_by_id[$entry_pid])) ? $pro_by_id[$entry_pid]
                             : (($pname_low !== '' && isset($pro_by_name[$pname_low])) ? $pro_by_name[$pname_low] : null);
                $canon_pid = $matched_pro ? (string)($matched_pro['id'] ?? $matched_pro['professional_id'] ?? $entry_pid) : ($entry_pid !== '' ? $entry_pid : 'pro-01');
                $canon_pname = $matched_pro ? (string)($matched_pro['name'] ?? $entry_pname) : $entry_pname;
                $hourly_c = $matched_pro ? intval($matched_pro['hourly_cost_cents'] ?? 0) : intval($entry['hourly_cost_cents'] ?? 0);
                $mins = max(0, intval($entry['minutes'] ?? 60));
                $cost_c = intval(round(($mins / 60.0) * $hourly_c));

                $cid = trim((string)($entry['contract_id'] ?? 'ct-001'));
                $ct = $ct_map[$cid] ?? null;
                $ct_label = ($ct && (!empty($ct['label']) || !empty($ct['name'])))
                    ? (string)($ct['label'] ?? $ct['name'])
                    : ('Contrato #' . $cid);

                $sid_in = trim((string)($entry['stage_id'] ?? ($entry['contract_stage_id'] ?? '')));
                $st_name_in = $sid_in !== '' ? dre_resolve_ts_stage_name($sid_in, $entry['stage_name'] ?? '') : '';
                $new_wl = [
                    'id' => 'wl-' . uniqid(),
                    'idempotency_key' => $idem,
                    'professional_id' => $canon_pid,
                    'professional_name' => $canon_pname,
                    'hourly_cost_cents' => $hourly_c,
                    'cost_cents' => $cost_c,
                    'contract_id' => $cid,
                    'contract_label' => $ct_label,
                    'stage_id' => $sid_in,
                    'stage_name' => $st_name_in,
                    'activity_type' => trim((string)($entry['activity_type'] ?? 'Atuação Jurídica')),
                    'start_time' => trim((string)($entry['start_time'] ?? '')),
                    'end_time' => trim((string)($entry['end_time'] ?? '')),
                    'pause_minutes' => max(0, intval($entry['pause_minutes'] ?? 0)),
                    'date' => $entry['work_date'] ?? date('Y-m-d'),
                    'work_date' => $entry['work_date'] ?? date('Y-m-d'),
                    'minutes' => $mins,
                    'status' => 'PENDING',
                    'description' => $entry['description'] ?? 'Apontamento Time Studio',
                    'created_at' => date('Y-m-d H:i:s')
                ];
                array_unshift($cur_logs, $new_wl);
                if ($idem !== '') $by_idem[$idem] = $new_wl;
                $changed = true;
                $synced[] = [
                    'idempotency_key' => $idem !== '' ? $idem : uniqid(),
                    'id' => $new_wl['id'],
                    'status' => 'PENDING'
                ];
            }
            if ($changed) dre_collection_save_all('worklogs', $cur_logs);
        }
        json_response(['synced' => $synced, 'count' => count($synced)]);
    }
}

function dre_dispatch_timestudio_core(array $ctx) {
    $ep_clean = $ctx['ep'];
    $method = $ctx['method'];
    $body = $ctx['body'];
    $get_request_json = $ctx['get_json'];
    $current_sess = $ctx['sess'];

    if ($ep_clean === 'timestudio/me') {
        dre_handle_timestudio_me($current_sess);
    }
    dre_handle_timestudio_catalog_routes($ep_clean, $method, $get_request_json);
    dre_handle_timestudio_entries_routes($ep_clean, $method, $body, $current_sess);
}

function dre_norm_ts_approval_status($raw) {
    $st = strtoupper(trim((string)$raw));
    if ($st === 'PENDENTE') return 'PENDING';
    if ($st === 'APROVADO') return 'APPROVED';
    if ($st === 'REJEITADO') return 'REJECTED';
    return in_array($st, ['PENDING', 'APPROVED', 'REJECTED'], true) ? $st : 'APPROVED';
}

function dre_handle_timestudio_approvals($ep_clean = 'timestudio/approvals', $method = 'GET', $get_request_json = null, $current_sess = []) {
    if ($method === 'POST' && preg_match('#^timestudio/approvals/([^/]+)/(approve|reject)$#', $ep_clean, $m)) {
        $target_id = urldecode($m[1]);
        $action = $m[2];
        $input = is_callable($get_request_json) ? ($get_request_json() ?: []) : [];
        $all_logs = dre_collection_get_all('worklogs');
        $found = null;
        foreach ($all_logs as &$wl) {
            if ((string)($wl['id'] ?? '') === $target_id) {
                if ($action === 'approve') {
                    $wl['status'] = 'APPROVED';
                    $wl['approved_at'] = date('c');
                    $wl['approved_by'] = (string)($current_sess['name'] ?? 'Admin');
                    unset($wl['rejection_reason']);
                } else {
                    $reason = trim((string)($input['reason'] ?? ''));
                    if ($reason === '') {
                        json_response(['error' => 'Justificativa obrigatória para rejeitar horas.'], 400);
                    }
                    $wl['status'] = 'REJECTED';
                    $wl['rejection_reason'] = $reason;
                    $wl['rejected_at'] = date('c');
                    $wl['rejected_by'] = (string)($current_sess['name'] ?? 'Admin');
                }
                $found = $wl;
                break;
            }
        }
        unset($wl);
        if (!$found) {
            json_response(['error' => 'Apontamento não encontrado.'], 404);
        }
        dre_collection_save_all('worklogs', $all_logs);
        json_response(['ok' => true, 'id' => $target_id, 'status' => $found['status'], 'worklog' => $found]);
    }

    $all_logs = dre_collection_get_all('worklogs');
    $pros_all = dre_collection_get_all('professionals');
    $cts_all = dre_collection_get_all('contracts');
    $pro_map = [];
    $pro_by_name = [];
    foreach ($pros_all as $pr) {
        $pk = (string)($pr['id'] ?? $pr['professional_id'] ?? '');
        $pn = function_exists('mb_strtolower') ? mb_strtolower(trim((string)($pr['name'] ?? '')), 'UTF-8') : strtolower(trim((string)($pr['name'] ?? '')));
        if ($pk !== '') $pro_map[$pk] = $pr;
        if ($pn !== '') $pro_by_name[$pn] = $pr;
    }
    $ct_map = [];
    foreach ($cts_all as $ct) {
        $ct_map[(string)($ct['id'] ?? '')] = $ct;
    }
    $status_filter = strtoupper(trim((string)($_GET['status'] ?? '')));
    if ($status_filter === 'ALL') $status_filter = '';

    $out_logs = [];
    foreach ($all_logs as $wl) {
        $st_norm = dre_norm_ts_approval_status($wl['status'] ?? 'APPROVED');
        if ($status_filter !== '' && $st_norm !== $status_filter) continue;
        $pid = (string)($wl['professional_id'] ?? '');
        $pname_raw = (string)($wl['professional_name'] ?? '');
        $pname_low = function_exists('mb_strtolower') ? mb_strtolower(trim($pname_raw), 'UTF-8') : strtolower(trim($pname_raw));
        $cid = (string)($wl['contract_id'] ?? '');
        $pr = ($pid !== '' && isset($pro_map[$pid])) ? $pro_map[$pid]
            : (($pname_low !== '' && isset($pro_by_name[$pname_low])) ? $pro_by_name[$pname_low] : null);
        $ct = $ct_map[$cid] ?? null;
        $mins = max(0, intval($wl['minutes'] ?? 0));
        $hourly_c = $pr ? intval($pr['hourly_cost_cents'] ?? 0) : intval($wl['hourly_cost_cents'] ?? 0);
        $cost_c = (isset($wl['cost_cents']) && intval($wl['cost_cents']) > 0)
            ? intval($wl['cost_cents'])
            : intval(round(($mins / 60.0) * $hourly_c));
        $wdate = (string)($wl['work_date'] ?? ($wl['date'] ?? date('Y-m-d')));
        $raw_ct_lbl = trim((string)($wl['contract_label'] ?? ''));
        $ct_lbl = ($ct && (!empty($ct['label']) || !empty($ct['name'])))
            ? (string)($ct['label'] ?? $ct['name'])
            : ($raw_ct_lbl !== '' ? $raw_ct_lbl : 'Contrato');
        $out_logs[] = [
            'id' => (string)($wl['id'] ?? ''),
            'work_date' => $wdate,
            'professional_id' => $pr ? (string)($pr['id'] ?? $pr['professional_id'] ?? $pid) : $pid,
            'professional_name' => $pname_raw !== '' ? $pname_raw : (string)($pr['name'] ?? 'Profissional'),
            'contract_id' => $cid,
            'contract_label' => $ct_lbl,
            'stage_id' => $wl['stage_id'] ?? null,
            'activity_type' => (string)($wl['activity_type'] ?? ''),
            'description' => (string)($wl['description'] ?? ''),
            'minutes' => $mins,
            'cost_cents' => $cost_c,
            'status' => $st_norm,
            'rejection_reason' => (string)($wl['rejection_reason'] ?? ''),
            'created_at' => (string)($wl['created_at'] ?? $wdate)
        ];
    }
    usort($out_logs, function ($a, $b) {
        $cmp = strcmp($b['work_date'], $a['work_date']);
        return $cmp !== 0 ? $cmp : strcmp($b['created_at'], $a['created_at']);
    });
    json_response($out_logs);
}

function dre_handle_timestudio_heartbeat($get_request_json, $current_sess) {
    $input = $get_request_json();
    $server_now_ms = (int)round(microtime(true) * 1000);
    $pro_id = trim((string)($input['professional_id'] ?? ''));
    $pro_email = strtolower(trim((string)($input['professional_email'] ?? ($current_sess['email'] ?? ''))));
    $pro_name = trim((string)($input['professional_name'] ?? ($current_sess['name'] ?? 'Advogado(a)')));
    $pro_name_norm = dre_ts_norm_lower($pro_name);
    $pro_role = trim((string)($input['role'] ?? ''));

    $pros_all = dre_collection_get_all('professionals');
    $matched_pro = null;
    foreach ($pros_all as $pr) {
        $pr_id = (string)($pr['id'] ?? $pr['professional_id'] ?? '');
        $pr_em = strtolower(trim((string)($pr['email'] ?? '')));
        $pr_nm_norm = dre_ts_norm_lower($pr['name'] ?? '');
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
        'stage_name' => !empty($input['stage_id']) ? dre_resolve_ts_stage_name($input['stage_id'], $input['stage_name'] ?? '') : '',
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
        $t_nm_norm = dre_ts_norm_lower($t['professional_name'] ?? '');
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

function dre_handle_timestudio_live() {
    $server_now_ms = (int)round(microtime(true) * 1000);
    $timers = dre_collection_get_all('active_timers');
    $pros = dre_collection_get_all('professionals');

    $pros_by_id = [];
    $pros_by_email = [];
    $pros_by_name = [];
    foreach ($pros as $p) {
        $pid_p = (string)($p['id'] ?? $p['professional_id'] ?? '');
        $em_p = strtolower(trim((string)($p['email'] ?? '')));
        $nm_p_norm = dre_ts_norm_lower($p['name'] ?? '');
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
        $nm_norm = dre_ts_norm_lower($t['professional_name'] ?? '');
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
        $nm_norm = dre_ts_norm_lower($p['name'] ?? '');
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
    usort($merged, function ($a, $b) use ($order_map) {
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

function dre_handle_timestudio_mail_config($method, $get_request_json) {
    if ($method === 'GET') {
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

    if ($method === 'POST') {
        $input = $get_request_json();
        $saved_mail_list = dre_collection_get_all('mail_settings');
        $prev = is_array($saved_mail_list[0] ?? null) ? $saved_mail_list[0] : [];
        $smtp_host = trim((string)($input['smtp_host'] ?? ($prev['smtp_host'] ?? '')));
        $smtp_user = trim((string)($input['smtp_user'] ?? ($prev['smtp_user'] ?? '')));
        $smtp_pass = array_key_exists('smtp_pass', $input) && (string)$input['smtp_pass'] !== '' ? (string)$input['smtp_pass'] : ($prev['smtp_pass'] ?? '');
        if ($smtp_pass !== '' && (stripos($smtp_host, 'gmail') !== false || stripos($smtp_host, 'googlemail') !== false)) {
            $smtp_pass = preg_replace('/\s+/', '', $smtp_pass);
        }
        $resend_in = array_key_exists('resend_api_key', $input) ? trim((string)$input['resend_api_key']) : null;
        $clear_resend = !empty($input['clear_resend']) || ($resend_in === '' && $smtp_host !== '' && $smtp_user !== '');
        $rec = [
            'id' => 'mail_default',
            'resend_api_key' => $clear_resend ? '' : (($resend_in !== null && $resend_in !== '') ? $resend_in : ($prev['resend_api_key'] ?? '')),
            'smtp_host' => $smtp_host,
            'smtp_port' => (int)($input['smtp_port'] ?? ($prev['smtp_port'] ?? 465)),
            'smtp_user' => $smtp_user,
            'smtp_pass' => $smtp_pass,
            'from_email' => trim((string)($input['from_email'] ?? ($prev['from_email'] ?? $smtp_user))),
            'from_name' => trim((string)($input['from_name'] ?? ($prev['from_name'] ?? 'DRE Jurídico'))),
            'updated_at' => date('Y-m-d H:i:s'),
        ];
        dre_collection_save_all('mail_settings', [$rec]);
        json_response(['ok' => true, 'has_resend' => !empty($rec['resend_api_key']), 'has_smtp' => (!empty($rec['smtp_host']) && !empty($rec['smtp_user']))]);
    }
}

function dre_handle_timestudio_invites($ep_clean, $method, $get_request_json, $current_sess) {
    if ($ep_clean === 'timestudio/invites' && $method === 'POST') {
        $input = $get_request_json();
        $prof_id = trim($input['professional_id'] ?? '');
        $email = trim($input['email'] ?? '');

        $prof_name = 'Advogado(a)';
        foreach (dre_collection_get_all('professionals') as $p) {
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
        $html_body = dre_build_timestudio_invite_email_html($prof_name, $office_name, $full_invite_url);
        $mail_res = dre_send_transactional_email($email, "Convite de Acesso ao Time Studio · {$office_name}", $html_body, trim((string)($current_sess['email'] ?? '')));

        $new_invite['email_sent'] = (bool)$mail_res['sent'];
        $new_invite['email_method'] = $mail_res['method'];
        $new_invite['email_error'] = $mail_res['error'];
        $new_invite['email_status'] = $mail_res['sent'] ? 'sent' : 'manual_required';

        json_response($new_invite, 201);
    }

    if ($ep_clean === 'timestudio/invite/verify' && $method === 'GET') {
        $tok = trim((string)($_GET['token'] ?? ''));
        $invites = dre_collection_get_all('timestudio_invites');
        $found = null;
        foreach ($invites as $inv) {
            if (($inv['token'] ?? '') === $tok && $tok !== '') { $found = $inv; break; }
        }
        if (!$found) json_response(['detail' => 'Convite não encontrado.'], 404);
        if (($found['status'] ?? '') === 'USADO') json_response(['detail' => 'Este convite já foi utilizado.'], 410);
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
        if (strlen($pwd) < 6) json_response(['detail' => 'A senha deve ter no mínimo 6 caracteres.'], 422);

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
        if (!$u) json_response(['detail' => 'Erro ao criar usuário do associado.'], 500);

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

function dre_dispatch_timestudio_team(array $ctx) {
    $ep_clean = $ctx['ep'];
    $method = $ctx['method'];
    $get_request_json = $ctx['get_json'];
    $current_sess = $ctx['sess'];

    if ($ep_clean === 'timestudio/approvals' || strpos($ep_clean, 'timestudio/approvals') === 0) {
        dre_handle_timestudio_approvals($ep_clean, $method, $get_request_json, $current_sess);
    }
    if ($ep_clean === 'timestudio/heartbeat' && $method === 'POST') {
        dre_handle_timestudio_heartbeat($get_request_json, $current_sess);
    }
    if ($ep_clean === 'timestudio/live' && $method === 'GET') {
        dre_handle_timestudio_live();
    }
    if ($ep_clean === 'timestudio/mail-config') {
        dre_handle_timestudio_mail_config($method, $get_request_json);
    }
    dre_handle_timestudio_invites($ep_clean, $method, $get_request_json, $current_sess);
}
