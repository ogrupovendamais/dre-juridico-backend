<?php
/**
 * Funcoes puras de calculo e agregacao gerencial do DRE Juridico.
 * Sem I/O, sem acesso a globals/banco: recebem colecoes e retornam arrays prontos para JSON.
 */

function dre_norm_lower($text) {
    $trimmed = trim((string)$text);
    return function_exists('mb_strtolower') ? mb_strtolower($trimmed, 'UTF-8') : strtolower($trimmed);
}

function dre_standard_stage_label($sid) {
    static $std_map = [
        'std:peticao_inicial' => 'Petição Inicial & Tutela de Urgência',
        'std:contestacao_replica' => 'Contestação / Réplica',
        'std:audiencia_instrucao' => 'Audiência Una / Instrução e Julgamento',
        'std:razoes_finais_sentenca' => 'Razões Finais & Sentença',
        'std:recurso_ordinario' => 'Recurso Ordinário (TRT / TJ)',
        'std:execucao_cumprimento' => 'Execução / Cumprimento de Sentença'
    ];
    return $std_map[(string)$sid] ?? '';
}

function dre_worklog_status_norm($raw) {
    $st = strtolower(trim((string)$raw));
    if ($st === 'pending' || $st === 'pendente') return 'pending';
    if ($st === 'rejected' || $st === 'rejeitado') return 'rejected';
    return 'approved';
}

function dre_compute_productivity_report($sel_month, array $all_contracts, array $all_worklogs, array $all_pros) {
    $pro_by_id = [];
    $pro_by_name = [];
    foreach ($all_pros as $pr) {
        $pid_k = (string)($pr['id'] ?? $pr['professional_id'] ?? '');
        $pnm_k = dre_norm_lower($pr['name'] ?? '');
        if ($pid_k !== '') $pro_by_id[$pid_k] = $pr;
        if ($pnm_k !== '') $pro_by_name[$pnm_k] = $pr;
    }

    $tot_mins = 0;
    $tot_cost_cents = 0;
    $ct_agg = [];
    $pro_agg = [];

    foreach ($all_worklogs as $wl) {
        if (dre_worklog_status_norm($wl['status'] ?? 'approved') !== 'approved') {
            continue;
        }
        $wl_date = (string)($wl['date'] ?? $wl['work_date'] ?? '');
        if ($sel_month !== '' && ($wl_date === '' || strpos($wl_date, $sel_month) !== 0)) {
            continue;
        }
        $mins = max(0, intval($wl['minutes'] ?? 0));
        $cid_wl = (string)($wl['contract_id'] ?? '');
        $pid_wl = (string)($wl['professional_id'] ?? '');
        $pnm_wl = trim((string)($wl['professional_name'] ?? 'Advogado(a)'));
        $pnm_wl_norm = dre_norm_lower($pnm_wl);

        $matched_pro = ($pid_wl !== '' && isset($pro_by_id[$pid_wl])) ? $pro_by_id[$pid_wl]
                     : (($pnm_wl_norm !== '' && isset($pro_by_name[$pnm_wl_norm])) ? $pro_by_name[$pnm_wl_norm] : null);
        $canon_pid = $matched_pro ? (string)($matched_pro['id'] ?? $matched_pro['professional_id'] ?? $pid_wl) : ($pid_wl ?: ('pro_' . md5($pnm_wl_norm)));
        $hourly_cents = $matched_pro ? intval($matched_pro['hourly_cost_cents'] ?? 0) : intval($wl['hourly_cost_cents'] ?? 0);
        $wl_cost_cents = isset($wl['cost_cents']) && intval($wl['cost_cents']) > 0
            ? intval($wl['cost_cents'])
            : intval(round(($mins / 60.0) * $hourly_cents));

        $tot_mins += $mins;
        $tot_cost_cents += $wl_cost_cents;

        if ($cid_wl !== '') {
            if (!isset($ct_agg[$cid_wl])) {
                $ct_agg[$cid_wl] = ['minutes' => 0, 'cost_hours_cents' => 0, 'pros' => []];
            }
            $ct_agg[$cid_wl]['minutes'] += $mins;
            $ct_agg[$cid_wl]['cost_hours_cents'] += $wl_cost_cents;
            if (!isset($ct_agg[$cid_wl]['pros'][$canon_pid])) {
                $pro_label = $matched_pro
                    ? ($matched_pro['name'] . (!empty($matched_pro['role']) ? ' (' . $matched_pro['role'] . ')' : ''))
                    : $pnm_wl;
                $ct_agg[$cid_wl]['pros'][$canon_pid] = [
                    'id' => $canon_pid,
                    'name' => $pro_label,
                    'minutes' => 0,
                    'cost_hours_cents' => 0
                ];
            }
            $ct_agg[$cid_wl]['pros'][$canon_pid]['minutes'] += $mins;
            $ct_agg[$cid_wl]['pros'][$canon_pid]['cost_hours_cents'] += $wl_cost_cents;
        }

        if (!isset($pro_agg[$canon_pid])) {
            $pro_agg[$canon_pid] = ['minutes' => 0, 'cost_hours_cents' => 0, 'contracts' => []];
        }
        $pro_agg[$canon_pid]['minutes'] += $mins;
        $pro_agg[$canon_pid]['cost_hours_cents'] += $wl_cost_cents;
        if ($cid_wl !== '') {
            if (!isset($pro_agg[$canon_pid]['contracts'][$cid_wl])) {
                $pro_agg[$canon_pid]['contracts'][$cid_wl] = [
                    'id' => $cid_wl,
                    'label' => (string)($wl['contract_label'] ?? $cid_wl),
                    'minutes' => 0,
                    'cost_hours_cents' => 0
                ];
            }
            $pro_agg[$canon_pid]['contracts'][$cid_wl]['minutes'] += $mins;
            $pro_agg[$canon_pid]['contracts'][$cid_wl]['cost_hours_cents'] += $wl_cost_cents;
        }
    }

    $contracts_out = [];
    foreach ($all_contracts as $ct) {
        $cid_c = (string)($ct['id'] ?? '');
        $agg = $ct_agg[$cid_c] ?? ['minutes' => 0, 'cost_hours_cents' => 0, 'pros' => []];
        $rev_cents = intval($ct['revenue_titles_cents'] ?? $ct['monthly_value_cents'] ?? $ct['fee_cents'] ?? 0);
        if ($rev_cents === 0 && isset($ct['valor']) && is_numeric($ct['valor'])) {
            $rev_cents = intval(round(floatval($ct['valor']) * 100));
        } elseif ($rev_cents === 0 && isset($ct['value']) && is_numeric($ct['value'])) {
            $rev_cents = intval(round(floatval($ct['value']) * 100));
        }
        $cost_c = $agg['cost_hours_cents'];
        $margin_pct = ($rev_cents > 0) ? round((($rev_cents - $cost_c) / $rev_cents) * 100, 1) : null;

        $ct['minutes'] = $agg['minutes'];
        $ct['cost_hours_cents'] = $cost_c;
        $ct['revenue_titles_cents'] = $rev_cents;
        $ct['candidate_margin_pct'] = $margin_pct;
        $ct['possible_double_counting'] = false;
        $ct['professionals'] = array_values($agg['pros']);
        $contracts_out[] = $ct;
    }

    $pros_out = [];
    foreach ($all_pros as $pr) {
        $pid_p = (string)($pr['id'] ?? $pr['professional_id'] ?? '');
        $pagg = $pro_agg[$pid_p] ?? ['minutes' => 0, 'cost_hours_cents' => 0, 'contracts' => []];
        $pr['minutes'] = $pagg['minutes'];
        $pr['cost_hours_cents'] = $pagg['cost_hours_cents'];
        $pr['contracts'] = array_values($pagg['contracts']);
        $pros_out[] = $pr;
    }

    return [
        'month' => $sel_month,
        'totals' => ['minutes' => $tot_mins, 'cost_hours_cents' => $tot_cost_cents],
        'contracts' => $contracts_out,
        'professionals' => $pros_out,
        'warnings' => []
    ];
}

function dre_compute_stage_intelligence_report($sel_month, array $all_contracts, array $all_customers, array $all_pros, array $all_worklogs, array $all_stages, array $specs_map) {
    $cust_by_id = [];
    foreach ($all_customers as $cu) {
        $cust_by_id[(string)($cu['id'] ?? '')] = $cu['name'] ?? ($cu['nome'] ?? 'Cliente');
    }
    $pro_by_id = [];
    $pro_by_name = [];
    foreach ($all_pros as $pr) {
        $pro_by_id[(string)($pr['id'] ?? $pr['professional_id'] ?? '')] = $pr;
        $pnorm = dre_norm_lower($pr['name'] ?? '');
        if ($pnorm !== '') $pro_by_name[$pnorm] = $pr;
    }

    $tot_actual = 0.0;
    $tot_approved = 0.0;
    $tot_pending = 0.0;
    $tot_cost_cents = 0;

    $ct_hours = [];
    $stage_hours = [];
    $pro_hours = [];
    $area_hours = [];

    foreach ($all_worklogs as $wl) {
        $wl_date = (string)($wl['date'] ?? $wl['work_date'] ?? '');
        if ($sel_month !== '' && ($wl_date === '' || strpos($wl_date, $sel_month) !== 0)) continue;
        $hrs = max(0, intval($wl['minutes'] ?? 0)) / 60.0;
        $st_wl = dre_worklog_status_norm($wl['status'] ?? 'approved');
        if ($st_wl === 'rejected') continue;
        $is_pend = ($st_wl === 'pending');
        $cid_wl = (string)($wl['contract_id'] ?? '');
        $sid_wl = trim((string)($wl['stage_id'] ?? ''));
        if ($sid_wl === '') $sid_wl = '__unassigned__';
        $pid_wl = (string)($wl['professional_id'] ?? '');
        $pnm_norm = dre_norm_lower($wl['professional_name'] ?? '');
        $matched_pro = ($pid_wl !== '' && isset($pro_by_id[$pid_wl])) ? $pro_by_id[$pid_wl]
                     : (($pnm_norm !== '' && isset($pro_by_name[$pnm_norm])) ? $pro_by_name[$pnm_norm] : null);
        $canon_pid = $matched_pro ? (string)($matched_pro['id'] ?? $matched_pro['professional_id'] ?? $pid_wl) : $pid_wl;
        $hourly_c = $matched_pro ? intval($matched_pro['hourly_cost_cents'] ?? 0) : intval($wl['hourly_cost_cents'] ?? 0);
        $cost_c = (isset($wl['cost_cents']) && intval($wl['cost_cents']) > 0)
            ? intval($wl['cost_cents'])
            : intval(round($hrs * $hourly_c));

        $tot_actual += $hrs;
        if ($is_pend) $tot_pending += $hrs;
        else { $tot_approved += $hrs; $tot_cost_cents += $cost_c; }

        if ($cid_wl !== '') {
            if (!isset($ct_hours[$cid_wl])) $ct_hours[$cid_wl] = ['actual' => 0.0, 'approved' => 0.0, 'pending' => 0.0, 'cost_cents' => 0];
            $ct_hours[$cid_wl]['actual'] += $hrs;
            if ($is_pend) $ct_hours[$cid_wl]['pending'] += $hrs;
            else { $ct_hours[$cid_wl]['approved'] += $hrs; $ct_hours[$cid_wl]['cost_cents'] += $cost_c; }

            if (!isset($stage_hours[$cid_wl])) $stage_hours[$cid_wl] = [];
            if (!isset($stage_hours[$cid_wl][$sid_wl])) $stage_hours[$cid_wl][$sid_wl] = ['actual' => 0.0, 'approved' => 0.0, 'pending' => 0.0, 'cost_cents' => 0];
            $stage_hours[$cid_wl][$sid_wl]['actual'] += $hrs;
            if ($is_pend) $stage_hours[$cid_wl][$sid_wl]['pending'] += $hrs;
            else { $stage_hours[$cid_wl][$sid_wl]['approved'] += $hrs; $stage_hours[$cid_wl][$sid_wl]['cost_cents'] += $cost_c; }
        }
        if ($canon_pid !== '') {
            if (!isset($pro_hours[$canon_pid])) $pro_hours[$canon_pid] = ['actual' => 0.0, 'approved' => 0.0, 'pending' => 0.0, 'cost_cents' => 0];
            $pro_hours[$canon_pid]['actual'] += $hrs;
            if ($is_pend) $pro_hours[$canon_pid]['pending'] += $hrs;
            else { $pro_hours[$canon_pid]['approved'] += $hrs; $pro_hours[$canon_pid]['cost_cents'] += $cost_c; }
        }
    }

    $stages_by_ct = [];
    $stage_name_map = [];
    foreach ($all_stages as $contract_stage) {
        $cid_s = (string)($contract_stage['contract_id'] ?? '');
        $sid_s = (string)($contract_stage['id'] ?? $contract_stage['stage_id'] ?? '');
        $snm_s = trim((string)($contract_stage['stage_name'] ?? $contract_stage['name'] ?? ''));
        if ($cid_s !== '') {
            $stages_by_ct[$cid_s][] = $contract_stage;
            if ($sid_s !== '' && $snm_s !== '') $stage_name_map[$cid_s][$sid_s] = $snm_s;
        }
    }
    foreach ($all_contracts as $ct_tmp) {
        $cid_t = (string)($ct_tmp['id'] ?? '');
        foreach ((is_array($ct_tmp['stages'] ?? null) ? $ct_tmp['stages'] : []) as $st_tmp) {
            $sid_t = (string)($st_tmp['id'] ?? $st_tmp['stage_id'] ?? '');
            $snm_t = trim((string)($st_tmp['stage_name'] ?? $st_tmp['name'] ?? ''));
            if ($cid_t !== '' && $sid_t !== '' && $snm_t !== '' && !isset($stage_name_map[$cid_t][$sid_t])) {
                $stage_name_map[$cid_t][$sid_t] = $snm_t;
            }
        }
    }

    $pro_stages = [];
    $pro_activities = [];
    foreach ($all_worklogs as $wl) {
        $wl_date = (string)($wl['date'] ?? $wl['work_date'] ?? '');
        if ($sel_month !== '' && ($wl_date === '' || strpos($wl_date, $sel_month) !== 0)) continue;
        $st_wl = dre_worklog_status_norm($wl['status'] ?? 'approved');
        if ($st_wl === 'rejected') continue;
        $mins_wl = max(0, intval($wl['minutes'] ?? 0));
        $hrs = $mins_wl / 60.0;
        $cid_wl = (string)($wl['contract_id'] ?? '');
        $sid_wl = trim((string)($wl['stage_id'] ?? ''));
        if ($sid_wl === '') $sid_wl = '__unassigned__';
        $pid_wl = (string)($wl['professional_id'] ?? '');
        $pnm_norm = dre_norm_lower($wl['professional_name'] ?? '');
        $matched_pro = ($pid_wl !== '' && isset($pro_by_id[$pid_wl])) ? $pro_by_id[$pid_wl]
                     : (($pnm_norm !== '' && isset($pro_by_name[$pnm_norm])) ? $pro_by_name[$pnm_norm] : null);
        $canon_pid = $matched_pro ? (string)($matched_pro['id'] ?? $matched_pro['professional_id'] ?? $pid_wl) : $pid_wl;
        if ($canon_pid === '') continue;

        $st_label = ($sid_wl === '__unassigned__')
            ? 'Atendimento Geral'
            : ($stage_name_map[$cid_wl][$sid_wl] ?? (dre_standard_stage_label($sid_wl) ?: (trim((string)($wl['stage_name'] ?? '')) ?: ('Etapa ' . $sid_wl))));
        $pro_stages[$canon_pid][$st_label] = ($pro_stages[$canon_pid][$st_label] ?? 0) + $mins_wl;

        $act_label = trim((string)($wl['activity_type'] ?? ''));
        if ($act_label === '') $act_label = 'Atuação Jurídica';
        $pro_activities[$canon_pid][$act_label] = ($pro_activities[$canon_pid][$act_label] ?? 0) + $mins_wl;
    }

    $tot_planned = 0.0;
    $contracts_out = [];
    foreach ($all_contracts as $ct) {
        $cid_c = (string)($ct['id'] ?? '');
        $area_c = trim((string)($specs_map[$cid_c] ?? ($ct['area'] ?? ($ct['legal_area'] ?? 'Geral'))));
        $ct_hours_entry = $ct_hours[$cid_c] ?? ['actual' => 0.0, 'approved' => 0.0, 'pending' => 0.0, 'cost_cents' => 0];

        $merged_stages = [];
        foreach ((is_array($ct['stages'] ?? null) ? $ct['stages'] : []) as $st_row) {
            $sid_k = (string)($st_row['id'] ?? $st_row['stage_id'] ?? '');
            if ($sid_k !== '') $merged_stages[$sid_k] = $st_row;
        }
        foreach (($stages_by_ct[$cid_c] ?? []) as $st_row) {
            $sid_k = (string)($st_row['id'] ?? $st_row['stage_id'] ?? '');
            if ($sid_k !== '') $merged_stages[$sid_k] = array_merge($merged_stages[$sid_k] ?? [], $st_row);
        }
        foreach (($stage_hours[$cid_c] ?? []) as $sid_wl => $sh_wl) {
            if (!isset($merged_stages[$sid_wl]) && $sh_wl['actual'] > 0) {
                $std_lbl = dre_standard_stage_label($sid_wl);
                $merged_stages[$sid_wl] = [
                    'id' => $sid_wl,
                    'stage_name' => $sid_wl === '__unassigned__' ? 'Atendimento Geral (sem etapa definida)' : ($std_lbl !== '' ? $std_lbl : ('Etapa ' . $sid_wl)),
                    'stage_order' => count($merged_stages) + 1,
                    'planned_hours' => 0.0,
                    'status' => 'EM_ANDAMENTO'
                ];
            }
        }

        $ct_st_list = [];
        $ct_planned = 0.0;
        $idx_ord = 1;
        foreach ($merged_stages as $sid_k => $st_row) {
            $pl_h = floatval($st_row['planned_hours'] ?? 0);
            $ct_planned += $pl_h;
            $sh = $stage_hours[$cid_c][$sid_k] ?? ['actual' => 0.0, 'approved' => 0.0, 'pending' => 0.0, 'cost_cents' => 0];
            $act_h = round($sh['actual'], 2);
            $app_h = round($sh['approved'], 2);
            $pen_h = round($sh['pending'], 2);
            $rem_h = round($pl_h - $act_h, 2);
            $dev_pct = $pl_h > 0 ? round((($act_h - $pl_h) / $pl_h) * 100.0, 1) : null;
            $st_status = strtoupper(trim((string)($st_row['status'] ?? ($act_h > 0 ? 'EM_ANDAMENTO' : 'PLANEJADA'))));
            $ord_val = intval($st_row['order_index'] ?? $st_row['stage_order'] ?? $idx_ord);
            $idx_ord++;
            $ct_st_list[] = [
                'id' => $sid_k,
                'stage_id' => $sid_k,
                'stage_name' => $st_row['stage_name'] ?? ($st_row['name'] ?? 'Etapa'),
                'order_index' => $ord_val,
                'stage_order' => $ord_val,
                'status' => $st_status,
                'planned_hours' => round($pl_h, 2),
                'actual_hours' => $act_h,
                'approved_hours' => $app_h,
                'pending_hours' => $pen_h,
                'remaining_hours' => $rem_h,
                'desvio_percentual' => $dev_pct,
                'approved_cost' => round($sh['cost_cents'] / 100.0, 2),
                'notes' => (string)($st_row['notes'] ?? ''),
            ];
        }
        $tot_planned += $ct_planned;
        $contracts_out[] = [
            'contract_id' => $cid_c,
            'id' => $cid_c,
            'title' => $ct['label'] ?? ($ct['name'] ?? ('Contrato #' . $cid_c)),
            'area' => $area_c,
            'customer_name' => $cust_by_id[(string)($ct['customer_id'] ?? '')] ?? ($ct['customer_name'] ?? 'Cliente'),
            'planned_hours' => round($ct_planned, 2),
            'actual_hours' => round($ct_hours_entry['actual'], 2),
            'approved_hours' => round($ct_hours_entry['approved'], 2),
            'pending_hours' => round($ct_hours_entry['pending'], 2),
            'approved_cost' => round($ct_hours_entry['cost_cents'] / 100.0, 2),
            'stages' => $ct_st_list
        ];
        if (!isset($area_hours[$area_c])) {
            $area_hours[$area_c] = [
                'area' => $area_c,
                'contract_count' => 0,
                'planned_hours' => 0.0,
                'actual_hours' => 0.0,
                'total_hours' => 0.0,
                'approved_hours' => 0.0,
                'cost_cents' => 0,
                'cost_approved_cents' => 0,
                'total_cost' => 0.0,
                'avg_hours_per_contract' => 0.0
            ];
        }
        $area_hours[$area_c]['contract_count'] += 1;
        $area_hours[$area_c]['planned_hours'] = round($area_hours[$area_c]['planned_hours'] + $ct_planned, 2);
        $area_hours[$area_c]['actual_hours'] = round($area_hours[$area_c]['actual_hours'] + $ct_hours_entry['actual'], 2);
        $area_hours[$area_c]['total_hours'] = $area_hours[$area_c]['actual_hours'];
        $area_hours[$area_c]['approved_hours'] = round($area_hours[$area_c]['approved_hours'] + $ct_hours_entry['approved'], 2);
        $area_hours[$area_c]['cost_cents'] += $ct_hours_entry['cost_cents'];
        $area_hours[$area_c]['cost_approved_cents'] = $area_hours[$area_c]['cost_cents'];
        $area_hours[$area_c]['total_cost'] = round($area_hours[$area_c]['cost_cents'] / 100.0, 2);
        $cnt_ar = $area_hours[$area_c]['contract_count'];
        $area_hours[$area_c]['avg_hours_per_contract'] = $cnt_ar > 0 ? round($area_hours[$area_c]['total_hours'] / $cnt_ar, 2) : 0.0;
    }

    $pros_out = [];
    foreach ($all_pros as $pr) {
        $pid_p = (string)($pr['id'] ?? $pr['professional_id'] ?? '');
        $ph = $pro_hours[$pid_p] ?? ['actual' => 0.0, 'approved' => 0.0, 'pending' => 0.0, 'cost_cents' => 0];

        $st_map = $pro_stages[$pid_p] ?? [];
        arsort($st_map);
        $top_stages = [];
        foreach (array_slice($st_map, 0, 3, true) as $s_name => $s_mins) {
            $top_stages[] = [
                'name' => $s_name,
                'minutes' => intval($s_mins),
                'hours' => round($s_mins / 60.0, 2)
            ];
        }

        $act_map = $pro_activities[$pid_p] ?? [];
        arsort($act_map);
        $top_activities = [];
        foreach (array_slice($act_map, 0, 3, true) as $a_name => $a_mins) {
            $top_activities[] = [
                'type' => $a_name,
                'name' => $a_name,
                'minutes' => intval($a_mins),
                'hours' => round($a_mins / 60.0, 2)
            ];
        }

        $pros_out[] = [
            'id' => $pid_p,
            'name' => $pr['name'] ?? 'Advogado(a)',
            'role' => $pr['role'] ?? 'Associado(a)',
            'hourly_cost_cents' => intval($pr['hourly_cost_cents'] ?? 0),
            'actual_hours' => round($ph['actual'], 2),
            'approved_hours' => round($ph['approved'], 2),
            'pending_hours' => round($ph['pending'], 2),
            'approved_cost' => round($ph['cost_cents'] / 100.0, 2),
            'top_stages' => $top_stages,
            'top_activities' => $top_activities
        ];
    }

    return [
        'month' => $sel_month,
        'totals' => [
            'planned_hours' => round($tot_planned, 2),
            'actual_hours' => round($tot_actual, 2),
            'approved_hours' => round($tot_approved, 2),
            'pending_hours' => round($tot_pending, 2),
            'saldo_hours' => round($tot_planned - $tot_actual, 2),
            'remaining_hours' => round($tot_planned - $tot_actual, 2),
            'desvio_percentual' => ($tot_planned > 0 ? round((($tot_actual - $tot_planned) / $tot_planned) * 100, 1) : null),
            'cost_approved_cents' => $tot_cost_cents,
            'approved_cost' => round($tot_cost_cents / 100.0, 2),
            'contracts_count' => count($contracts_out),
            'alerts_count' => 0
        ],
        'contracts' => $contracts_out,
        'professionals' => $pros_out,
        'areas' => array_values($area_hours),
        'alerts' => []
    ];
}

function dre_compute_management_overview($sel_month, $prev_month, array $all_entries, array $targets_map, array $specs_map, array $custom_areas) {
    $month_totals = ['receita_centavos' => 0, 'custo_centavos' => 0, 'despesa_centavos' => 0, 'resultado_centavos' => 0];
    $prev_month_totals = ['receita_centavos' => 0, 'custo_centavos' => 0, 'despesa_centavos' => 0, 'resultado_centavos' => 0];
    $areas_map = [];
    $sem_area_c = 0;

    foreach ($all_entries as $e) {
        $dt = (string)($e['data'] ?? '');
        $val_c = intval(round(floatval($e['valor'] ?? 0) * 100));
        $tp = (string)($e['tipo'] ?? '');
        $ar = trim((string)($e['area'] ?? ''));

        if ($ar === '' && $tp === 'receita') $sem_area_c += $val_c;

        if ($sel_month === '' || strpos($dt, $sel_month) === 0) {
            if ($tp === 'receita') $month_totals['receita_centavos'] += $val_c;
            elseif ($tp === 'custo') $month_totals['custo_centavos'] += $val_c;
            elseif ($tp === 'despesa') $month_totals['despesa_centavos'] += $val_c;

            if ($ar !== '' && in_array($tp, ['receita', 'custo', 'despesa'], true)) {
                if (!isset($areas_map[$ar])) {
                    $areas_map[$ar] = ['receita_centavos' => 0, 'custo_centavos' => 0, 'despesa_centavos' => 0, 'resultado_parcial_centavos' => 0];
                }
                if ($tp === 'receita') $areas_map[$ar]['receita_centavos'] += $val_c;
                elseif ($tp === 'custo') $areas_map[$ar]['custo_centavos'] += $val_c;
                elseif ($tp === 'despesa') $areas_map[$ar]['despesa_centavos'] += $val_c;
                $areas_map[$ar]['resultado_parcial_centavos'] = $areas_map[$ar]['receita_centavos'] - $areas_map[$ar]['custo_centavos'] - $areas_map[$ar]['despesa_centavos'];
            }
        } elseif ($prev_month !== '' && strpos($dt, $prev_month) === 0) {
            if ($tp === 'receita') $prev_month_totals['receita_centavos'] += $val_c;
            elseif ($tp === 'custo') $prev_month_totals['custo_centavos'] += $val_c;
            elseif ($tp === 'despesa') $prev_month_totals['despesa_centavos'] += $val_c;
        }
    }
    $month_totals['resultado_centavos'] = $month_totals['receita_centavos'] - $month_totals['custo_centavos'] - $month_totals['despesa_centavos'];
    $prev_month_totals['resultado_centavos'] = $prev_month_totals['receita_centavos'] - $prev_month_totals['custo_centavos'] - $prev_month_totals['despesa_centavos'];

    $var_pct = ($prev_month_totals['receita_centavos'] > 0)
        ? round((($month_totals['receita_centavos'] - $prev_month_totals['receita_centavos']) / $prev_month_totals['receita_centavos']) * 100, 1)
        : ($month_totals['receita_centavos'] > 0 ? 100.0 : 0.0);

    $goal_c = isset($targets_map[$sel_month]) ? intval($targets_map[$sel_month]) : null;
    $ating_pct = ($goal_c !== null && $goal_c > 0) ? round(($month_totals['receita_centavos'] / $goal_c) * 100, 1) : 0.0;
    $diff_c = ($goal_c !== null && $goal_c > 0) ? ($month_totals['receita_centavos'] - $goal_c) : null;

    $base_areas = ['Trabalhista', 'Cível', 'Previdenciário', 'Empresarial', 'Tributário', 'Família e Sucessões', 'Criminal', 'Administrativo', 'Ambiental', 'Consultivo Cível & Imobiliário', 'Trabalhista Patronal', 'Outros'];
    foreach ($custom_areas as $ca) {
        $nm_ca = trim((string)(is_array($ca) ? ($ca['name'] ?? '') : $ca));
        if ($nm_ca !== '' && !in_array($nm_ca, $base_areas, true)) $base_areas[] = $nm_ca;
    }

    return [
        'mes_selecionado' => $sel_month,
        'mes_anterior' => ($prev_month_totals['receita_centavos'] > 0 || $prev_month_totals['custo_centavos'] > 0 || $prev_month_totals['despesa_centavos'] > 0) ? $prev_month : '',
        'comparativo' => [
            'atual' => $month_totals,
            'anterior' => $prev_month_totals,
            'variacao_receita_pct' => $var_pct
        ],
        'meta' => [
            'receita_centavos' => $goal_c,
            'atingimento_pct' => $ating_pct,
            'diferenca_centavos' => $diff_c
        ],
        'areas_selecionadas' => !empty($areas_map) ? $areas_map : (object)[],
        'meses' => [$sel_month],
        'especialidades' => $base_areas,
        'classificacoes' => !empty($specs_map) ? $specs_map : (object)[],
        'valores_segretados_total' => [
            'sem_area_centavos' => $sem_area_c,
            'condicionais_centavos' => 0
        ]
    ];
}

function dre_compute_planning_report($sel_month, array $pros, array $all_worklogs, array $month_caps, array $pools_all) {
    $pro_by_id = [];
    $pro_by_name = [];
    foreach ($pros as $pr) {
        $pk = (string)($pr['id'] ?? $pr['professional_id'] ?? '');
        $pn = dre_norm_lower($pr['name'] ?? '');
        if ($pk !== '') $pro_by_id[$pk] = $pk;
        if ($pn !== '') $pro_by_name[$pn] = $pk;
    }
    $logged_by_pro = [];
    $logged_total = 0;
    foreach ($all_worklogs as $wl) {
        if (dre_worklog_status_norm($wl['status'] ?? 'approved') !== 'approved') continue;
        $wl_date = (string)($wl['date'] ?? $wl['work_date'] ?? '');
        if ($sel_month !== '' && ($wl_date === '' || strpos($wl_date, $sel_month) !== 0)) continue;
        $mins = max(0, intval($wl['minutes'] ?? 0));
        $logged_total += $mins;
        $pid_w = (string)($wl['professional_id'] ?? '');
        $pnm_w = dre_norm_lower($wl['professional_name'] ?? '');
        $canon_pid = ($pid_w !== '' && isset($pro_by_id[$pid_w])) ? $pro_by_id[$pid_w]
                   : (($pnm_w !== '' && isset($pro_by_name[$pnm_w])) ? $pro_by_name[$pnm_w] : $pid_w);
        if ($canon_pid !== '') {
            $logged_by_pro[$canon_pid] = ($logged_by_pro[$canon_pid] ?? 0) + $mins;
        }
    }

    $avail_total = 0;
    $pros_out = [];
    foreach ($pros as $pr) {
        $pid_p = (string)($pr['id'] ?? $pr['professional_id'] ?? '');
        $avail_m = isset($month_caps[$pid_p]) ? intval($month_caps[$pid_p]) : intval($pr['available_minutes'] ?? 9600);
        $log_m = intval($logged_by_pro[$pid_p] ?? 0);
        $avail_total += $avail_m;
        $util_pct = $avail_m > 0 ? round(($log_m / $avail_m) * 100.0, 1) : 0.0;
        $pr_item = $pr;
        $pr_item['id'] = $pid_p;
        $pr_item['available_minutes'] = $avail_m;
        $pr_item['logged_minutes'] = $log_m;
        $pr_item['utilization_pct'] = $util_pct;
        $pr_item['over_capacity'] = ($avail_m > 0 && $log_m > $avail_m);
        $pros_out[] = $pr_item;
    }

    $pools_month = [];
    foreach ($pools_all as $pl) {
        if (($pl['month'] ?? '') === $sel_month) {
            $amt_c = intval($pl['amount_cents'] ?? 0);
            $pl['allocated_per_minute_cents'] = $logged_total > 0 ? round($amt_c / $logged_total, 2) : 0;
            $pools_month[] = $pl;
        }
    }

    return [
        'month' => $sel_month,
        'logged_minutes_total' => $logged_total,
        'available_minutes_total' => $avail_total,
        'professionals' => $pros_out,
        'pools' => $pools_month,
        'warnings' => []
    ];
}
