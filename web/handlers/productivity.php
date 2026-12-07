<?php
/**
 * Handlers de Produtividade, Equipe, Areas, Etapas e Planejamento.
 */
function dre_dispatch_productivity_crud(array $ctx) {
    $ep_clean = $ctx['ep'];
    $method = $ctx['method'];
    $get_request_json = $ctx['get_json'];

    $sync_pro_capacity = function($pro_id, $avail_min, $month = '') {
        $m_key = preg_match('/^\d{4}-\d{2}$/', trim((string)$month)) ? trim((string)$month) : date('Y-m');
        $cap_map = dre_kv_get('planning_capacities_map', []);
        if (!is_array($cap_map)) $cap_map = [];
        if (!isset($cap_map[$m_key]) || !is_array($cap_map[$m_key])) $cap_map[$m_key] = [];
        $cap_map[$m_key][$pro_id] = $avail_min;
        dre_kv_set('planning_capacities_map', $cap_map);
    };

    // 3. POST /api/productivity/professionals
    if ($ep_clean === 'productivity/professionals' && $method === 'POST') {
        $input = $get_request_json();
        $name = trim($input['name'] ?? 'Novo Profissional');
        $cost = floatval($input['hourly_cost'] ?? 150.0);
        $role = trim($input['role'] ?? 'Advogado(a) Associado(a)');
        $hourly_cents = intval(round($cost * 100));
        $raw_avail = isset($input['available_minutes']) ? intval($input['available_minutes']) : 9600;
        $avail_min = ($raw_avail >= 1 && $raw_avail <= 44640) ? $raw_avail : 9600;

        $pros = dre_collection_get_all('professionals');
        $new_id = 'pro-' . uniqid();
        $new_pro = [
            'id' => $new_id,
            'professional_id' => $new_id,
            'name' => $name,
            'role' => $role,
            'hourly_cost_cents' => $hourly_cents,
            'available_minutes' => $avail_min
        ];
        $pros[] = $new_pro;
        dre_collection_save_all('professionals', $pros);
        $sync_pro_capacity($new_id, $avail_min, $input['month'] ?? '');
        json_response($new_pro, 201);
    }

    // 4. GET /api/productivity/professionals
    if ($ep_clean === 'productivity/professionals' && $method === 'GET') {
        json_response(dre_collection_get_all('professionals'));
    }

    // 5. POST /api/productivity/worklogs
    if ($ep_clean === 'productivity/worklogs' && $method === 'POST') {
        $input = $get_request_json();
        $logs = dre_collection_get_all('worklogs');
        $new_id = 'wl-' . uniqid();
        $pro_id = $input['professional_id'] ?? 'pro-01';
        $contract_id = $input['contract_id'] ?? 'ct-01';
        $prof_name = 'Advogado';
        foreach (dre_collection_get_all('professionals') as $p) {
            if (($p['id'] ?? '') === $pro_id || ($p['professional_id'] ?? '') === $pro_id) {
                $prof_name = $p['name'];
                break;
            }
        }

        $new_log = [
            'id' => $new_id,
            'professional_id' => $pro_id,
            'professional_name' => $prof_name,
            'contract_id' => $contract_id,
            'contract_label' => 'Contrato #' . $contract_id,
            'date' => !empty($input['date']) ? $input['date'] : date('Y-m-d'),
            'minutes' => isset($input['minutes']) ? max(0, intval($input['minutes'])) : 60,
            'description' => !empty($input['description']) ? trim($input['description']) : 'Apontamento técnico jurídico',
            'created_at' => date('Y-m-d H:i:s')
        ];
        array_unshift($logs, $new_log);
        dre_collection_save_all('worklogs', $logs);
        json_response($new_log, 201);
    }

    // 6. GET /api/productivity/worklogs
    if ($ep_clean === 'productivity/worklogs' && $method === 'GET') {
        json_response(array_values(dre_collection_get_all('worklogs')));
    }

    // /api/areas
    if ($ep_clean === 'areas') {
        $custom_areas = dre_collection_get_all('custom_areas');
        $default_areas = [
            ['name' => 'Trabalhista', 'is_custom' => false],
            ['name' => 'Cível', 'is_custom' => false],
            ['name' => 'Previdenciário', 'is_custom' => false],
            ['name' => 'Empresarial', 'is_custom' => false],
            ['name' => 'Tributário', 'is_custom' => false],
            ['name' => 'Família e Sucessões', 'is_custom' => false],
            ['name' => 'Criminal', 'is_custom' => false],
            ['name' => 'Administrativo', 'is_custom' => false],
            ['name' => 'Ambiental', 'is_custom' => false],
            ['name' => 'Consultivo Cível & Imobiliário', 'is_custom' => false],
            ['name' => 'Trabalhista Patronal', 'is_custom' => false],
            ['name' => 'Outros', 'is_custom' => false]
        ];

        if ($method === 'POST') {
            $input = $get_request_json();
            $name = trim((string)($input['name'] ?? ''));
            if ($name === '') {
                json_response(['error' => 'Informe o nome da área jurídica.'], 400);
            }
            foreach (array_merge($default_areas, $custom_areas) as $existing) {
                if (strcasecmp(trim((string)($existing['name'] ?? '')), $name) === 0) {
                    json_response(['error' => "A área jurídica \"{$name}\" já existe no catálogo."], 409);
                }
            }
            $new_area = ['name' => $name, 'is_custom' => true];
            $custom_areas[] = $new_area;
            dre_collection_save_all('custom_areas', $custom_areas);
            json_response(['ok' => true, 'name' => $name, 'is_custom' => true], 201);
        }

        json_response(array_merge($default_areas, $custom_areas));
    }

    // 4.4 PUT /api/productivity/professionals/{id}
    if (strpos($ep_clean, 'productivity/professionals/') === 0 && ($method === 'PUT' || $method === 'POST')) {
        $pro_id = trim(substr($ep_clean, strlen('productivity/professionals/')));
        $input = $get_request_json();
        $pros = dre_collection_get_all('professionals');
        foreach ($pros as &$p) {
            if (($p['id'] ?? '') === $pro_id || ($p['professional_id'] ?? '') === $pro_id) {
                if (isset($input['name']) && trim((string)$input['name']) !== '') $p['name'] = trim((string)$input['name']);
                if (isset($input['role']) && trim((string)$input['role']) !== '') $p['role'] = trim((string)$input['role']);
                if (isset($input['hourly_cost'])) $p['hourly_cost_cents'] = intval(round(floatval($input['hourly_cost']) * 100));
                if (isset($input['available_minutes'])) {
                    $raw_avail = intval($input['available_minutes']);
                    $avail_min = ($raw_avail >= 1 && $raw_avail <= 44640) ? $raw_avail : 9600;
                    $p['available_minutes'] = $avail_min;
                    $sync_pro_capacity($pro_id, $avail_min, $input['month'] ?? '');
                }
                break;
            }
        }
        unset($p);
        dre_collection_save_all('professionals', $pros);
        json_response(['ok' => true, 'id' => $pro_id, 'message' => 'Profissional atualizado com sucesso.']);
    }

    // 7. DELETE /api/areas/{name}
    if (strpos($ep_clean, 'areas/') === 0 && $method === 'DELETE') {
        $area_name = urldecode(trim(substr($ep_clean, strlen('areas/'))));
        $custom_areas = dre_collection_get_all('custom_areas');
        if (!empty($custom_areas)) {
            $custom_areas = array_values(array_filter($custom_areas, function($ca) use ($area_name) {
                return strcasecmp($ca['name'] ?? '', $area_name) !== 0;
            }));
            dre_collection_save_all('custom_areas', $custom_areas);
        }
        json_response(['ok' => true, 'name' => $area_name]);
    }

    // 8. DELETE /api/productivity/worklogs/{id}
    if (strpos($ep_clean, 'productivity/worklogs/') === 0 && $method === 'DELETE') {
        $del_wl_id = trim(substr($ep_clean, strlen('productivity/worklogs/')));
        $logs = dre_collection_get_all('worklogs');
        $logs_after = array_values(array_filter($logs, function($w) use ($del_wl_id) {
            return (string)($w['id'] ?? '') !== $del_wl_id;
        }));
        dre_collection_save_all('worklogs', $logs_after);
        json_response(['ok' => true, 'deleted_id' => $del_wl_id, 'message' => 'Apontamento excluído com sucesso.']);
    }

    // 9. DELETE /api/productivity/professionals/{id}
    if (strpos($ep_clean, 'productivity/professionals/') === 0 && $method === 'DELETE') {
        $pro_id = trim(substr($ep_clean, strlen('productivity/professionals/')));
        $pros = dre_collection_get_all('professionals');
        $pros_clean = array_values(array_filter($pros, function($p) use ($pro_id) {
            return ($p['id'] ?? '') !== $pro_id && ($p['professional_id'] ?? '') !== $pro_id;
        }));
        dre_collection_save_all('professionals', $pros_clean);

        $timers = dre_collection_get_all('active_timers');
        $timers_clean = array_values(array_filter($timers, function($t) use ($pro_id) {
            return ($t['professional_id'] ?? '') !== $pro_id && ($t['id'] ?? '') !== $pro_id;
        }));
        dre_collection_save_all('active_timers', $timers_clean);

        json_response(['ok' => true, 'message' => 'Profissional excluído.']);
    }
}

function dre_dispatch_productivity_reports(array $ctx) {
    $ep_clean = $ctx['ep'];

    // 4. Intercepta /api/productivity
    if ($ep_clean === 'productivity') {
        $sel_month = isset($_GET['month']) ? trim((string)$_GET['month']) : date('Y-m');
        $out_prod = dre_compute_productivity_report(
            $sel_month,
            dre_collection_get_all('contracts'),
            dre_collection_get_all('worklogs'),
            dre_collection_get_all('professionals')
        );
        json_response($out_prod);
    }

    // 5. Intercepta /api/productivity/professionals (fallback)
    if ($ep_clean === 'productivity/professionals') {
        json_response(dre_collection_get_all('professionals'));
    }

    // 6. Intercepta /api/productivity/stages
    if ($ep_clean === 'productivity/stages') {
        $sel_month = isset($_GET['month']) ? trim((string)$_GET['month']) : date('Y-m');
        $specs_map = dre_kv_get('management_specialties_map', []);
        if (!is_array($specs_map)) $specs_map = [];
        $out_stages = dre_compute_stage_intelligence_report(
            $sel_month,
            dre_collection_get_all('contracts'),
            dre_collection_get_all('customers'),
            dre_collection_get_all('professionals'),
            dre_collection_get_all('worklogs'),
            dre_collection_get_all('contract_stages'),
            $specs_map
        );
        json_response($out_stages);
    }

    // 7. Intercepta /api/productivity/stages/benchmarks
    if ($ep_clean === 'productivity/stages/benchmarks') {
        json_response([
            'benchmarks' => [],
            'cohorts' => [],
            'limitations_note' => 'Benchmarks disponíveis conforme apontamentos forem registrados.'
        ]);
    }

    // 9. Intercepta /api/planning
    if ($ep_clean === 'planning') {
        $sel_month = !empty($_GET['month']) ? trim($_GET['month']) : date('Y-m');
        $cap_map = dre_kv_get('planning_capacities_map', []);
        if (!is_array($cap_map)) $cap_map = [];
        $month_caps = is_array($cap_map[$sel_month] ?? null) ? $cap_map[$sel_month] : [];
        $out_plan = dre_compute_planning_report(
            $sel_month,
            dre_collection_get_all('professionals'),
            dre_collection_get_all('worklogs'),
            $month_caps,
            dre_collection_get_all('planning_overhead_pools')
        );
        json_response($out_plan);
    }
}
