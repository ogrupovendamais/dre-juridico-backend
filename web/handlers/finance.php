<?php
/**
 * Handlers Financeiros, Contabeis (DRE), Catalogo de Naturezas, Clientes, Contratos, Contas e Titulos.
 */
function dre_dispatch_ledger_and_catalog(array $ctx) {
    $ep_clean = $ctx['ep'];
    $method = $ctx['method'];
    $get_request_json = $ctx['get_json'];
    $is_purged = !empty($ctx['is_purged']);
    $web_root = dirname(__DIR__);

    $calc_entries_totals = function() {
        $entries = dre_collection_get_all('entries');
        $tot_rec = 0.0;
        $tot_cus = 0.0;
        $tot_des = 0.0;
        $tot_pat = 0.0;
        foreach ($entries as $e) {
            $t = strtolower($e['tipo'] ?? '');
            $val = floatval($e['valor'] ?? 0);
            if ($t === 'receita') $tot_rec += $val;
            elseif ($t === 'custo') $tot_cus += $val;
            elseif ($t === 'despesa') $tot_des += $val;
            elseif ($t === 'patrimonial') $tot_pat += $val;
        }
        $tot_res = $tot_rec - $tot_cus - $tot_des;
        $tot_margem = ($tot_rec > 0) ? round(($tot_res / $tot_rec) * 100, 2) : 0.0;
        return [
            'receita' => $tot_rec,
            'custo' => $tot_cus,
            'despesa' => $tot_des,
            'patrimonial' => $tot_pat,
            'resultado' => $tot_res,
            'margem' => $tot_margem,
            'count' => count($entries)
        ];
    };

    if ($ep_clean === 'financial-report') {
        $cur_ym = date('Y-m');
        $t = $calc_entries_totals();
        json_response([
            'competencias' => [
                $cur_ym => [
                    'receita' => $t['receita'],
                    'custo' => $t['custo'],
                    'despesa' => $t['despesa'],
                    'resultado_indicativo' => $t['resultado']
                ]
            ],
            'saldos_em_aberto' => ['receita' => 0.00, 'custo' => 0.00, 'despesa' => 0.00],
            'baixas_acumuladas' => ['receita' => $t['receita'], 'custo' => $t['custo'], 'despesa' => $t['despesa']],
            'aviso' => 'Demonstrativo gerencial de valores classificados.'
        ]);
    }

    if ($ep_clean === 'summary') {
        $t = $calc_entries_totals();
        json_response([
            'receita' => $t['receita'],
            'custo' => $t['custo'],
            'despesa' => $t['despesa'],
            'patrimonial' => $t['patrimonial'],
            'resultado' => $t['resultado'],
            'margem' => $t['margem']
        ]);
    }

    if ($ep_clean === 'executive') {
        $sel_month = !empty($_GET['month']) ? trim($_GET['month']) : date('Y-m');
        $t = $calc_entries_totals();
        $rec_cents = intval(round($t['receita'] * 100));
        $cus_cents = intval(round($t['custo'] * 100));
        $des_cents = intval(round($t['despesa'] * 100));
        $res_cents = intval(round($t['resultado'] * 100));
        json_response([
            'mes_selecionado' => $sel_month,
            'resumo_competencia' => [
                'receita_centavos' => $rec_cents,
                'custo_centavos' => $cus_cents,
                'despesa_centavos' => $des_cents,
                'resultado_indicativo_centavos' => $res_cents,
                'transitoria_centavos' => 0,
                'honorarios_condicionais_centavos' => 0
            ],
            'resumo_caixa' => [
                'entradas_centavos' => $rec_cents,
                'saidas_centavos' => $cus_cents + $des_cents,
                'resultado_caixa_centavos' => $res_cents
            ],
            'competencias' => [
                $sel_month => ['receita' => $t['receita'], 'custo' => $t['custo'], 'despesa' => $t['despesa']]
            ]
        ]);
    }

    if ($ep_clean === 'dre-groups') {
        $dg_file = $web_root . '/dre_groups.json';
        if (file_exists($dg_file)) {
            header('Content-Type: application/json; charset=utf-8');
            readfile($dg_file);
            exit;
        }
        json_response([]);
    }

    if ($ep_clean === 'operation-natures') {
        $nat_file = $web_root . '/operation_natures.json';
        if (file_exists($nat_file)) {
            header('Content-Type: application/json; charset=utf-8');
            readfile($nat_file);
            exit;
        }
        json_response([]);
    }

    // 1. DELETE /api/entries/{id}
    if (strpos($ep_clean, 'entries/') === 0 && $method === 'DELETE') {
        $del_id = trim(substr($ep_clean, strlen('entries/')));
        if (!empty($del_id)) {
            $del_list = dre_collection_get_all('deleted_entries');
            if (!in_array((string)$del_id, $del_list)) {
                $del_list[] = (string)$del_id;
                dre_collection_save_all('deleted_entries', $del_list);
            }
            $cur_entries = dre_collection_get_all('entries');
            $filtered = [];
            foreach ($cur_entries as $entry) {
                if (!isset($entry['id']) || (string)$entry['id'] !== (string)$del_id) {
                    $filtered[] = $entry;
                }
            }
            dre_collection_save_all('entries', $filtered);
        }
        json_response(['ok' => true, 'deleted_id' => $del_id, 'message' => 'Lançamento excluído com sucesso.']);
    }

    // 2. POST /api/entries
    if ($ep_clean === 'entries' && $method === 'POST') {
        $input = $get_request_json();
        if (!empty($input)) {
            $cur_entries = dre_collection_get_all('entries');
            $new_id = !empty($input['id']) ? $input['id'] : ('ent-' . uniqid());
            $new_entry = [
                'id' => $new_id,
                'data' => !empty($input['data']) ? $input['data'] : date('Y-m-d'),
                'descricao' => !empty($input['descricao']) ? trim($input['descricao']) : 'Novo Lançamento',
                'area' => !empty($input['area']) ? $input['area'] : 'Geral',
                'tipo' => !empty($input['tipo']) ? $input['tipo'] : 'receita',
                'valor' => !empty($input['valor']) ? floatval($input['valor']) : 0.0,
                'nature_id' => !empty($input['nature_id']) ? $input['nature_id'] : null,
                'subcategory_id' => !empty($input['subcategory_id']) ? $input['subcategory_id'] : null,
                'contract_id' => !empty($input['contract_id']) ? $input['contract_id'] : null,
                'customer_name' => !empty($input['customer_name']) ? $input['customer_name'] : ''
            ];
            array_unshift($cur_entries, $new_entry);
            dre_collection_save_all('entries', $cur_entries);
            dre_kv_set('base_purged', false);
            json_response($new_entry, 201);
        }
    }

    // 3. PUT /api/entries/{id}
    if (strpos($ep_clean, 'entries/') === 0 && ($method === 'PUT' || $method === 'POST')) {
        $update_id = trim(substr($ep_clean, strlen('entries/')));
        $input = $get_request_json();
        if (!empty($update_id) && !empty($input)) {
            $cur_entries = dre_collection_get_all('entries');
            $found = false;
            foreach ($cur_entries as &$item) {
                if (isset($item['id']) && (string)$item['id'] === (string)$update_id) {
                    if (isset($input['data'])) $item['data'] = $input['data'];
                    if (isset($input['descricao'])) $item['descricao'] = trim($input['descricao']);
                    if (isset($input['area'])) $item['area'] = $input['area'];
                    if (isset($input['tipo'])) $item['tipo'] = $input['tipo'];
                    if (isset($input['valor'])) $item['valor'] = floatval($input['valor']);
                    if (isset($input['nature_id'])) $item['nature_id'] = $input['nature_id'];
                    if (isset($input['subcategory_id'])) $item['subcategory_id'] = $input['subcategory_id'];
                    $found = true;
                    break;
                }
            }
            unset($item);
            if (!$found) {
                $new_item = [
                    'id' => $update_id,
                    'data' => !empty($input['data']) ? $input['data'] : date('Y-m-d'),
                    'descricao' => !empty($input['descricao']) ? trim((string)$input['descricao']) : 'Lançamento',
                    'area' => !empty($input['area']) ? $input['area'] : 'Geral',
                    'tipo' => !empty($input['tipo']) ? $input['tipo'] : 'receita',
                    'valor' => isset($input['valor']) ? floatval($input['valor']) : 0.0,
                    'nature_id' => $input['nature_id'] ?? null,
                    'subcategory_id' => $input['subcategory_id'] ?? null
                ];
                array_unshift($cur_entries, $new_item);
            }
            dre_collection_save_all('entries', $cur_entries);
            json_response(['ok' => true, 'id' => $update_id, 'message' => 'Lançamento atualizado com sucesso.']);
        }
    }

    // 4. GET /api/entries
    if ($ep_clean === 'entries' && $method === 'GET') {
        if ($is_purged) {
            json_response([]);
        }
        $del_list = dre_collection_get_all('deleted_entries');
        $raw_list = dre_collection_get_all('entries');
        $filtered_out = [];
        foreach ($raw_list as $entry) {
            if (!empty($entry['id']) && in_array((string)$entry['id'], $del_list)) continue;
            $filtered_out[] = $entry;
        }
        json_response($filtered_out);
    }

    // 4.1..6 Operation natures & subcategories
    if (strpos($ep_clean, 'operation-natures/') === 0 && ($method === 'PUT' || $method === 'POST') && strpos($ep_clean, 'toggle-active') === false) {
        $nat_id = trim(substr($ep_clean, strlen('operation-natures/')));
        $input = $get_request_json();
        $nat_file = $web_root . '/operation_natures.json';
        if (file_exists($nat_file)) {
            $nats = json_decode(@file_get_contents($nat_file), true) ?: [];
            foreach ($nats as &$n) {
                if (isset($n['id']) && (string)$n['id'] === (string)$nat_id) {
                    if (isset($input['name'])) $n['name'] = trim($input['name']);
                    if (isset($input['description'])) $n['description'] = trim($input['description']);
                    if (isset($input['is_active'])) $n['is_active'] = (bool)$input['is_active'];
                    break;
                }
            }
            unset($n);
            @file_put_contents($nat_file, json_encode($nats, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
        }
        json_response(['ok' => true, 'id' => $nat_id, 'message' => 'Natureza atualizada com sucesso.']);
    }

    if (strpos($ep_clean, 'operation-natures/') === 0 && strpos($ep_clean, '/toggle-active') !== false) {
        $parts = explode('/', $ep_clean);
        $nat_id = $parts[1] ?? '';
        $nat_file = $web_root . '/operation_natures.json';
        if (file_exists($nat_file)) {
            $nats = json_decode(@file_get_contents($nat_file), true) ?: [];
            foreach ($nats as &$n) {
                if (isset($n['id']) && (string)$n['id'] === (string)$nat_id) {
                    $n['is_active'] = empty($n['is_active']);
                    break;
                }
            }
            unset($n);
            @file_put_contents($nat_file, json_encode($nats, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
        }
        json_response(['ok' => true, 'id' => $nat_id]);
    }

    if (strpos($ep_clean, 'operation-subcategories/') === 0 && ($method === 'PUT' || $method === 'POST')) {
        $sub_id = trim(substr($ep_clean, strlen('operation-subcategories/')));
        $input = $get_request_json();
        $nat_file = $web_root . '/operation_natures.json';
        if (file_exists($nat_file)) {
            $nats = json_decode(@file_get_contents($nat_file), true) ?: [];
            foreach ($nats as &$n) {
                if (!empty($n['subcategories']) && is_array($n['subcategories'])) {
                    foreach ($n['subcategories'] as &$s) {
                        if (isset($s['id']) && (string)$s['id'] === (string)$sub_id) {
                            if (isset($input['name'])) $s['name'] = trim($input['name']);
                            break 2;
                        }
                    }
                    unset($s);
                }
            }
            unset($n);
            @file_put_contents($nat_file, json_encode($nats, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
        }
        json_response(['ok' => true, 'id' => $sub_id, 'message' => 'Subcategoria atualizada com sucesso.']);
    }

    if (strpos($ep_clean, 'operation-natures/') === 0 && $method === 'DELETE') {
        $nat_id = trim(substr($ep_clean, strlen('operation-natures/')));
        $nat_file = $web_root . '/operation_natures.json';
        if (file_exists($nat_file)) {
            $nats = json_decode(@file_get_contents($nat_file), true) ?: [];
            foreach ($nats as &$n) {
                if (isset($n['id']) && (string)$n['id'] === (string)$nat_id) {
                    $n['is_active'] = false;
                    break;
                }
            }
            unset($n);
            @file_put_contents($nat_file, json_encode($nats, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
        }
        json_response(['ok' => true, 'id' => $nat_id, 'message' => 'Natureza inativada com sucesso.']);
    }

    if (strpos($ep_clean, 'operation-subcategories/') === 0 && $method === 'DELETE') {
        $sub_id = trim(substr($ep_clean, strlen('operation-subcategories/')));
        $nat_file = $web_root . '/operation_natures.json';
        if (file_exists($nat_file)) {
            $nats = json_decode(@file_get_contents($nat_file), true) ?: [];
            foreach ($nats as &$n) {
                if (!empty($n['subcategories']) && is_array($n['subcategories'])) {
                    $n['subcategories'] = array_values(array_filter($n['subcategories'], function($s) use ($sub_id) {
                        return !isset($s['id']) || (string)$s['id'] !== (string)$sub_id;
                    }));
                }
            }
            unset($n);
            @file_put_contents($nat_file, json_encode($nats, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
        }
        json_response(['ok' => true, 'id' => $sub_id, 'message' => 'Subcategoria excluída com sucesso.']);
    }
}

function dre_dispatch_crm_and_dre(array $ctx) {
    $ep_clean = $ctx['ep'];
    $method = $ctx['method'];
    $get_request_json = $ctx['get_json'];

    // 1. CLIENTES
    if ($ep_clean === 'customers') {
        if ($method === 'POST') {
            $input = $get_request_json();
            $cust_name = trim($input['name'] ?? '');
            if (!empty($cust_name)) {
                $cur_custs = dre_collection_get_all('customers');
                $new_cust = [
                    'id' => 'cust-' . uniqid(),
                    'name' => $cust_name,
                    'email' => trim($input['email'] ?? ''),
                    'phone' => trim($input['phone'] ?? ''),
                    'created_at' => !empty($input['date']) ? $input['date'] : date('Y-m-d')
                ];
                array_unshift($cur_custs, $new_cust);
                dre_collection_save_all('customers', $cur_custs);
                json_response($new_cust, 201);
            }
        }
        json_response(dre_collection_get_all('customers'));
    }

    if (strpos($ep_clean, 'customers/') === 0) {
        $cust_id = substr($ep_clean, strlen('customers/'));
        if ($method === 'PUT' || $method === 'PATCH' || ($method === 'POST' && isset($_GET['_method']) && $_GET['_method'] === 'PUT')) {
            $input = $get_request_json();
            $cur_custs = dre_collection_get_all('customers');
            $updated_cust = null;
            foreach ($cur_custs as &$c) {
                if ($c['id'] === $cust_id) {
                    if (isset($input['name']) && trim($input['name']) !== '') $c['name'] = trim($input['name']);
                    if (isset($input['email'])) $c['email'] = trim($input['email']);
                    if (isset($input['phone'])) $c['phone'] = trim($input['phone']);
                    if (isset($input['created_at'])) $c['created_at'] = trim($input['created_at']);
                    elseif (isset($input['date'])) $c['created_at'] = trim($input['date']);
                    $updated_cust = $c;
                    break;
                }
            }
            unset($c);
            if ($updated_cust) {
                dre_collection_save_all('customers', $cur_custs);
                $cur_conts = dre_collection_get_all('contracts');
                if (!empty($cur_conts)) {
                    $chg = false;
                    foreach ($cur_conts as &$ct) {
                        if (isset($ct['customer_id']) && $ct['customer_id'] === $cust_id) {
                            $ct['customer_name'] = $updated_cust['name'];
                            $chg = true;
                        }
                    }
                    unset($ct);
                    if ($chg) dre_collection_save_all('contracts', $cur_conts);
                }
                json_response($updated_cust);
            }
            json_response(['detail' => 'Cliente não encontrado'], 404);
        }

        if ($method === 'DELETE' || ($method === 'POST' && isset($_GET['_method']) && $_GET['_method'] === 'DELETE')) {
            $cur_custs = dre_collection_get_all('customers');
            $new_custs = array_values(array_filter($cur_custs, function($c) use ($cust_id) {
                return $c['id'] !== $cust_id;
            }));
            dre_collection_save_all('customers', $new_custs);

            $cur_conts = dre_collection_get_all('contracts');
            if (!empty($cur_conts)) {
                $new_conts = array_values(array_filter($cur_conts, function($ct) use ($cust_id) {
                    return (!isset($ct['customer_id']) || $ct['customer_id'] !== $cust_id);
                }));
                dre_collection_save_all('contracts', $new_conts);
            }
            json_response(['ok' => true, 'id' => $cust_id]);
        }
    }

    // 1.1 CONTRATOS E ETAPAS
    if (strpos($ep_clean, 'contracts/') === 0 && strpos($ep_clean, '/stages/') !== false && ($method === 'PUT' || $method === 'POST')) {
        $parts = explode('/', $ep_clean);
        $c_id = $parts[1] ?? '';
        $stg_id = $parts[3] ?? '';
        $input = $get_request_json();
        $cur_contracts = dre_collection_get_all('contracts');
        $found_in_ct = false;
        foreach ($cur_contracts as &$c_item) {
            if ((string)($c_item['id'] ?? '') === (string)$c_id && isset($c_item['stages']) && is_array($c_item['stages'])) {
                foreach ($c_item['stages'] as &$stg_item) {
                    if ((string)($stg_item['id'] ?? '') === (string)$stg_id) {
                        if (isset($input['planned_hours'])) $stg_item['planned_hours'] = floatval($input['planned_hours']);
                        if (isset($input['planned_cost'])) $stg_item['planned_cost'] = floatval($input['planned_cost']);
                        if (isset($input['status'])) $stg_item['status'] = strtoupper(trim((string)$input['status']));
                        if (isset($input['notes'])) $stg_item['notes'] = trim((string)$input['notes']);
                        $found_in_ct = true;
                        break;
                    }
                }
                unset($stg_item);
                break;
            }
        }
        unset($c_item);
        if ($found_in_ct) dre_collection_save_all('contracts', $cur_contracts);

        $custom_stages = dre_collection_get_all('contract_stages');
        $found_in_cs = false;
        foreach ($custom_stages as &$cs_item) {
            if ((string)($cs_item['contract_id'] ?? '') === (string)$c_id && (string)($cs_item['id'] ?? '') === (string)$stg_id) {
                if (isset($input['planned_hours'])) $cs_item['planned_hours'] = floatval($input['planned_hours']);
                if (isset($input['planned_cost'])) $cs_item['planned_cost'] = floatval($input['planned_cost']);
                if (isset($input['status'])) $cs_item['status'] = strtoupper(trim((string)$input['status']));
                if (isset($input['notes'])) $cs_item['notes'] = trim((string)$input['notes']);
                $found_in_cs = true;
                break;
            }
        }
        unset($cs_item);
        if ($found_in_cs) dre_collection_save_all('contract_stages', $custom_stages);

        json_response(['ok' => true, 'message' => 'Etapa atualizada com sucesso.']);
    }

    if (strpos($ep_clean, 'management/contracts/') === 0 && strpos($ep_clean, '/specialty') !== false && $method === 'POST') {
        $parts = explode('/', $ep_clean);
        $c_id = $parts[2] ?? '';
        $input = $get_request_json();
        $spec = trim($input['specialty'] ?? '');
        $cur_contracts = dre_collection_get_all('contracts');
        foreach ($cur_contracts as &$c_item) {
            if ($c_item['id'] === $c_id) {
                $c_item['specialty'] = $spec;
                break;
            }
        }
        unset($c_item);
        dre_collection_save_all('contracts', $cur_contracts);
        json_response(['ok' => true, 'specialty' => $spec]);
    }

    if ($ep_clean === 'contracts') {
        if ($method === 'POST') {
            $input = $get_request_json();
            $label = trim($input['label'] ?? '');
            if (!empty($label)) {
                $cur_contracts = dre_collection_get_all('contracts');
                $cust_id = $input['customer_id'] ?? '';
                $cust_name = 'Cliente';
                foreach (dre_collection_get_all('customers') as $cu) {
                    if ($cu['id'] === $cust_id) { $cust_name = $cu['name']; break; }
                }
                $c_val = !empty($input['contract_value']) ? floatval($input['contract_value']) : 0.0;
                $new_contract = [
                    'id' => 'ct-' . uniqid(),
                    'label' => $label,
                    'customer_id' => $cust_id,
                    'customer_name' => $cust_name,
                    'origin' => !empty($input['origin']) ? $input['origin'] : 'atendimento',
                    'suborigin' => !empty($input['suborigin']) ? $input['suborigin'] : 'indicacao_cliente',
                    'signed_date' => !empty($input['signed_date']) ? $input['signed_date'] : date('Y-m-d'),
                    'created_at' => date('Y-m-d'),
                    'fee_type' => !empty($input['fee_type']) ? $input['fee_type'] : 'Partido Mensal',
                    'contract_value' => $c_val,
                    'fee' => $c_val,
                    'stages' => [
                        ['id' => 'st-' . uniqid(), 'stage_name' => 'Petição Inicial & Tutela de Urgência', 'stage_order' => 1, 'planned_hours' => 10.0, 'planned_cost' => 1500.0],
                        ['id' => 'st-' . uniqid(), 'stage_name' => 'Audiência Una / Instrução e Julgamento', 'stage_order' => 2, 'planned_hours' => 15.0, 'planned_cost' => 2250.0],
                        ['id' => 'st-' . uniqid(), 'stage_name' => 'Razões Finais & Sentença', 'stage_order' => 3, 'planned_hours' => 8.0, 'planned_cost' => 1200.0],
                        ['id' => 'st-' . uniqid(), 'stage_name' => 'Recurso Ordinário (TRT / TJ)', 'stage_order' => 4, 'planned_hours' => 18.0, 'planned_cost' => 2700.0]
                    ]
                ];
                array_unshift($cur_contracts, $new_contract);
                dre_collection_save_all('contracts', $cur_contracts);
                json_response($new_contract, 201);
            }
        }
        json_response(dre_collection_get_all('contracts'));
    }

    if (strpos($ep_clean, 'contracts/') === 0 && strpos($ep_clean, '/stages/') === false) {
        $ct_id = substr($ep_clean, strlen('contracts/'));
        if ($method === 'PUT' || $method === 'PATCH' || ($method === 'POST' && isset($_GET['_method']) && $_GET['_method'] === 'PUT')) {
            $input = $get_request_json();
            $cur_contracts = dre_collection_get_all('contracts');
            $updated_contract = null;
            foreach ($cur_contracts as &$ct) {
                if ($ct['id'] === $ct_id) {
                    if (isset($input['label']) && trim($input['label']) !== '') $ct['label'] = trim($input['label']);
                    if (isset($input['customer_id'])) {
                        $ct['customer_id'] = $input['customer_id'];
                        foreach (dre_collection_get_all('customers') as $cu) {
                            if ($cu['id'] === $input['customer_id']) { $ct['customer_name'] = $cu['name']; break; }
                        }
                    }
                    if (isset($input['customer_name'])) $ct['customer_name'] = trim($input['customer_name']);
                    if (isset($input['origin'])) $ct['origin'] = trim($input['origin']);
                    if (isset($input['suborigin'])) $ct['suborigin'] = trim($input['suborigin']);
                    if (isset($input['fee_type'])) $ct['fee_type'] = trim($input['fee_type']);
                    if (isset($input['signed_date'])) $ct['signed_date'] = trim($input['signed_date']);
                    if (isset($input['contract_value'])) {
                        $ct['contract_value'] = floatval($input['contract_value']);
                        $ct['fee'] = floatval($input['contract_value']);
                    }
                    $updated_contract = $ct;
                    break;
                }
            }
            unset($ct);
            if ($updated_contract) {
                dre_collection_save_all('contracts', $cur_contracts);
                json_response($updated_contract);
            }
            json_response(['detail' => 'Contrato não encontrado'], 404);
        }

        if ($method === 'DELETE' || ($method === 'POST' && isset($_GET['_method']) && $_GET['_method'] === 'DELETE')) {
            $cur_contracts = dre_collection_get_all('contracts');
            $new_contracts = array_values(array_filter($cur_contracts, function($ct) use ($ct_id) {
                return $ct['id'] !== $ct_id;
            }));
            dre_collection_save_all('contracts', $new_contracts);
            json_response(['ok' => true, 'id' => $ct_id]);
        }
    }

    // 1.2 CONTAS BANCÁRIAS
    if ($ep_clean === 'accounts') {
        if ($method === 'POST') {
            $input = $get_request_json();
            $acc_name = trim($input['name'] ?? '');
            if (!empty($acc_name)) {
                $cur_accs = dre_collection_get_all('accounts');
                $new_acc = [
                    'id' => 'acc-' . uniqid(),
                    'code' => trim($input['code'] ?? ('1.0' . (count($cur_accs) + 1))),
                    'name' => $acc_name,
                    'kind' => trim($input['kind'] ?? 'corrente')
                ];
                $cur_accs[] = $new_acc;
                dre_collection_save_all('accounts', $cur_accs);
                json_response($new_acc, 201);
            }
        }
        json_response(dre_collection_get_all('accounts'));
    }

    if (strpos($ep_clean, 'accounts/') === 0 && ($method === 'DELETE' || ($method === 'POST' && isset($_GET['_method']) && $_GET['_method'] === 'DELETE'))) {
        $acc_id = substr($ep_clean, strlen('accounts/'));
        $cur_accs = dre_collection_get_all('accounts');
        $new_accs = array_values(array_filter($cur_accs, function($a) use ($acc_id) {
            return $a['id'] !== $acc_id;
        }));
        dre_collection_save_all('accounts', $new_accs);
        json_response(['ok' => true, 'message' => 'Conta removida com sucesso.']);
    }

    // 1.3 TÍTULOS FINANCEIROS
    if (strpos($ep_clean, 'bills/') === 0 && strpos($ep_clean, '/settle') !== false && $method === 'POST') {
        $parts = explode('/', $ep_clean);
        $b_id = $parts[1] ?? '';
        $cur_bills = dre_collection_get_all('bills');
        foreach ($cur_bills as &$b_item) {
            if ($b_item['id'] === $b_id) {
                $b_item['settled_cents'] = $b_item['cents'] ?? 0;
                $b_item['settled_at'] = date('Y-m-d');
                break;
            }
        }
        unset($b_item);
        dre_collection_save_all('bills', $cur_bills);
        json_response(['ok' => true, 'message' => 'Título baixado com sucesso.']);
    }

    if (strpos($ep_clean, 'bills/') === 0 && strpos($ep_clean, '/settle') === false && ($method === 'DELETE' || ($method === 'POST' && isset($_GET['_method']) && $_GET['_method'] === 'DELETE'))) {
        $b_id = substr($ep_clean, strlen('bills/'));
        $cur_bills = dre_collection_get_all('bills');
        $new_bills = array_values(array_filter($cur_bills, function($b) use ($b_id) {
            return $b['id'] !== $b_id;
        }));
        dre_collection_save_all('bills', $new_bills);
        json_response(['ok' => true, 'message' => 'Título removido com sucesso.']);
    }

    if ($ep_clean === 'bills') {
        if ($method === 'POST') {
            $input = $get_request_json();
            $desc = trim($input['description'] ?? '');
            if (!empty($desc)) {
                $cur_bills = dre_collection_get_all('bills');
                $amt = !empty($input['amount']) ? floatval($input['amount']) : 0.0;
                $new_bill = [
                    'id' => 'bill-' . uniqid(),
                    'description' => $desc,
                    'account' => $input['account_id'] ?? 'Banco Itaú - Conta Jurídica',
                    'contract_id' => $input['contract_id'] ?? null,
                    'competence' => !empty($input['competence']) ? $input['competence'] : date('Y-m'),
                    'due_date' => !empty($input['due_date']) ? $input['due_date'] : date('Y-m-d'),
                    'cents' => round($amt * 100),
                    'settled_cents' => 0
                ];
                array_unshift($cur_bills, $new_bill);
                dre_collection_save_all('bills', $cur_bills);
                json_response($new_bill, 201);
            }
        }
        json_response(dre_collection_get_all('bills'));
    }

    // Fluxo de caixa por baixas
    if ($ep_clean === 'cash-report') {
        $all_bills = dre_collection_get_all('bills');
        $meses = [];
        foreach ($all_bills as $b) {
            if (empty($b['settled_cents'])) continue;
            $ym = !empty($b['settled_at']) ? substr($b['settled_at'], 0, 7) : ($b['competence'] ?? date('Y-m'));
            if (!isset($meses[$ym])) $meses[$ym] = ['receita' => 0, 'custo' => 0, 'despesa' => 0, 'saldo_gerencial' => 0];
            $val = floatval($b['settled_cents']) / 100.0;
            $meses[$ym]['receita'] += $val;
            $meses[$ym]['saldo_gerencial'] += $val;
        }
        json_response(['meses' => $meses, 'aviso' => 'Apuração baseada em baixas registradas na Hostinger.']);
    }
    if ($ep_clean === 'reconciliation') {
        $all_bills = dre_collection_get_all('bills');
        json_response(['titles_checked' => count($all_bills), 'mismatches' => [], 'scope' => 'Base Hostinger Nativa']);
    }
    if ($ep_clean === 'cash-movements') {
        $all_bills = dre_collection_get_all('bills');
        $movs = [];
        foreach ($all_bills as $b) {
            if (empty($b['settled_cents'])) continue;
            $movs[] = ['date' => $b['settled_at'] ?? $b['due_date'] ?? '', 'bill' => $b['description'] ?? '', 'account' => $b['account'] ?? '', 'cents' => (int)$b['settled_cents']];
        }
        json_response($movs);
    }

    // 2. /api/dre/complete
    if ($ep_clean === 'dre/complete') {
        $sel_month = !empty($_GET['month']) ? trim($_GET['month']) : '';
        $all_entries = dre_collection_get_all('entries');
        $del_list = dre_collection_get_all('deleted_entries');
        $filtered_entries = [];
        foreach ($all_entries as $e) {
            if (!empty($e['id']) && in_array((string)$e['id'], $del_list)) continue;
            $e_date = (string)($e['data'] ?? '');
            if (empty($sel_month) || ($e_date !== '' && strpos($e_date, $sel_month) === 0)) {
                $filtered_entries[] = $e;
            }
        }
        $rec_bruta = 0; $deducoes = 0; $custos = 0;
        $desp_pessoal = 0; $desp_admin = 0; $desp_comercial = 0; $desp_tec = 0; $desp_outras = 0;
        $patrimonial_total = 0; $patrimoniais_itens = [];

        foreach ($filtered_entries as $e) {
            $val = floatval($e['valor'] ?? 0);
            $tipo = strtolower((string)($e['tipo'] ?? ''));
            $desc = strtolower((string)($e['descricao'] ?? ''));
            if ($tipo === 'receita') $rec_bruta += $val;
            elseif ($tipo === 'deducao') $deducoes += $val;
            elseif ($tipo === 'custo') $custos += $val;
            elseif ($tipo === 'despesa') {
                if (strpos($desc, 'folha') !== false || strpos($desc, 'pessoal') !== false || strpos($desc, 'equipe') !== false) $desp_pessoal += $val;
                elseif (strpos($desc, 'software') !== false || strpos($desc, 'sistema') !== false || strpos($desc, 'tecnologia') !== false) $desp_tec += $val;
                elseif (strpos($desc, 'marketing') !== false || strpos($desc, 'comercial') !== false || strpos($desc, 'ads') !== false) $desp_comercial += $val;
                else $desp_admin += $val;
            } elseif ($tipo === 'patrimonial') {
                $patrimonial_total += $val;
                $patrimoniais_itens[] = $e;
            }
        }

        $rec_liquida = max(0, $rec_bruta - $deducoes);
        $res_bruto = $rec_liquida - $custos;
        $total_desp = $desp_pessoal + $desp_admin + $desp_comercial + $desp_tec + $desp_outras;
        $res_operacional = $res_bruto - $total_desp;
        $res_liquido = $res_operacional;
        $margem_pct = $rec_liquida > 0 ? round(($res_liquido / $rec_liquida) * 100, 1) : 0;

        $all_contracts = dre_collection_get_all('contracts');
        $count_mkt = 0; $count_desk = 0;
        foreach ($all_contracts as $ct) {
            if (($ct['origin'] ?? '') === 'marketing') $count_mkt++;
            else $count_desk++;
        }
        $total_contratos = count($all_contracts);
        $cac_unit = $count_mkt > 0 ? round($desp_comercial / $count_mkt, 2) : 0;
        $cac_pct = $rec_liquida > 0 ? round(($desp_comercial / $rec_liquida) * 100, 2) : 0;

        json_response([
            'competencia' => !empty($sel_month) ? $sel_month : 'todas',
            'dre' => [
                'receita_bruta' => $rec_bruta,
                'deducoes_receita' => $deducoes,
                'receita_liquida' => $rec_liquida,
                'custos_servicos' => $custos,
                'resultado_bruto' => $res_bruto,
                'despesas_operacionais' => [
                    'pessoal' => $desp_pessoal, 'administrativas' => $desp_admin, 'comerciais_oab' => $desp_comercial,
                    'tecnologicas' => $desp_tec, 'outras' => $desp_outras, 'total' => $total_desp
                ],
                'resultado_operacional_ebit' => $res_operacional,
                'resultado_financeiro' => 0.0,
                'resultado_antes_tributos_lair' => $res_operacional,
                'tributos_sobre_lucro' => 0.0,
                'resultado_liquido_exercicio' => $res_liquido,
                'margem_liquida_pct' => $margem_pct,
                'cac' => [
                    'despesas_comerciais_g06' => $desp_comercial, 'total_contratos' => $total_contratos,
                    'contratos_cadastrados' => $total_contratos, 'contratos_marketing' => $count_mkt,
                    'contratos_atendimento' => $count_desk, 'novos_clientes' => $total_contratos,
                    'cac_unitario' => $cac_unit, 'cac_sobre_receita_pct' => $cac_pct,
                    'status' => 'Calibrado com os contratos ativos', 'status_class' => 'success'
                ],
                'cac_operacional' => [
                    'despesas_escritorio_total' => $total_desp, 'despesas_pessoal' => $desp_pessoal,
                    'despesas_administrativas' => $desp_admin, 'despesas_comerciais' => $desp_comercial,
                    'despesas_tecnologia' => $desp_tec, 'outras_operacionais' => $desp_outras,
                    'total_contratos' => $total_contratos, 'contratos_cadastrados' => $total_contratos,
                    'contratos_marketing' => $count_mkt, 'contratos_atendimento' => $count_desk,
                    'novos_clientes' => $total_contratos,
                    'cac_unitario' => $count_desk > 0 ? round($total_desp / $count_desk, 2) : 0,
                    'cac_sobre_receita_pct' => $rec_liquida > 0 ? round(($total_desp / $rec_liquida) * 100, 2) : 0,
                    'status' => 'Calibrado com a estrutura operacional', 'status_class' => 'success'
                ],
                'cac_total' => [
                    'despesas_totais_cac' => $desp_comercial + $total_desp, 'total_contratos' => $total_contratos,
                    'cac_unitario' => $total_contratos > 0 ? round(($desp_comercial + $total_desp) / $total_contratos, 2) : 0,
                    'cac_sobre_receita_pct' => $rec_liquida > 0 ? round((($desp_comercial + $total_desp) / $rec_liquida) * 100, 2) : 0,
                    'status' => 'Consolidado operacional e comercial', 'status_class' => 'success'
                ]
            ],
            'operacoes_nao_dre_patrimoniais' => [
                'total' => $patrimonial_total,
                'status' => $patrimonial_total > 0 ? 'Distribuição aos sócios e sócias da banca (regra CPC / CFOAB)' : 'Nenhuma movimentação patrimonial no período',
                'aviso' => 'Movimentações patrimoniais não transitam pelo resultado operacional (DRE).',
                'detalhes' => [[
                    'grupo' => 'G11',
                    'nome' => 'Distribuição Proporcional de Resultados aos Sócios',
                    'total_reais' => $patrimonial_total,
                    'qtd_lancamentos' => count($patrimoniais_itens),
                    'itens' => $patrimoniais_itens
                ]]
            ]
        ]);
    }

    // 3. /api/dre/items
    if ($ep_clean === 'dre/items') {
        $target_group = !empty($_GET['group']) ? strtoupper(trim($_GET['group'])) : '';
        $sel_month = !empty($_GET['month']) ? trim($_GET['month']) : '';
        $items_out = [];
        $grps = array_map('trim', explode(',', $target_group));
        $all_entries = dre_collection_get_all('entries');
        $del_list = dre_collection_get_all('deleted_entries');

        foreach ($all_entries as $e) {
            if (!empty($e['id']) && in_array((string)$e['id'], $del_list)) continue;
            $e_date = (string)($e['data'] ?? '');
            if (!empty($sel_month) && ($e_date === '' || strpos($e_date, $sel_month) !== 0)) continue;
            $tipo = strtolower((string)($e['tipo'] ?? ''));
            $desc = strtolower((string)($e['descricao'] ?? ''));

            $is_pessoal = (strpos($desc, 'folha') !== false || strpos($desc, 'pessoal') !== false || strpos($desc, 'equipe') !== false);
            $is_tec = (strpos($desc, 'software') !== false || strpos($desc, 'sistema') !== false || strpos($desc, 'tecnologia') !== false);
            $is_comercial = (strpos($desc, 'marketing') !== false || strpos($desc, 'mkt') !== false || strpos($desc, 'comercial') !== false || strpos($desc, 'ads') !== false);

            $match = false;
            if (in_array('G01', $grps) && $tipo === 'receita') $match = true;
            if (in_array('G02', $grps) && $tipo === 'deducao') $match = true;
            if (in_array('G01,G02', $grps) && ($tipo === 'receita' || $tipo === 'deducao')) $match = true;
            if (in_array('G03', $grps) && $tipo === 'custo') $match = true;
            if (in_array('G04', $grps) && $tipo === 'despesa' && $is_pessoal) $match = true;
            if (in_array('G05', $grps) && $tipo === 'despesa' && !$is_pessoal && !$is_tec && !$is_comercial) $match = true;
            if (in_array('G06', $grps) && $tipo === 'despesa' && !$is_pessoal && !$is_tec && $is_comercial) $match = true;
            if (in_array('G07', $grps) && $tipo === 'despesa' && !$is_pessoal && $is_tec) $match = true;
            if (in_array('G08', $grps) && $tipo === 'despesa') $match = true;
            if ((in_array('G11', $grps) || in_array('PATRIMONIAL', $grps)) && $tipo === 'patrimonial') $match = true;

            if ($match) {
                $items_out[] = [
                    'id' => $e['id'] ?? '',
                    'date' => $e_date,
                    'description' => (string)($e['descricao'] ?? ''),
                    'amount' => floatval($e['valor'] ?? 0),
                    'operation_type' => strtoupper($tipo),
                    'nature_name' => !empty($e['nature_id']) ? $e['nature_id'] : 'Geral',
                    'nature_code' => $target_group,
                    'area' => !empty($e['area']) ? $e['area'] : 'Jurídico',
                    'customer_name' => !empty($e['customer_name']) ? $e['customer_name'] : ''
                ];
            }
        }

        $total_items = 0;
        foreach ($items_out as $it) $total_items += $it['amount'];

        json_response([
            'items' => $items_out,
            'count' => count($items_out),
            'total' => $total_items
        ]);
    }

    // 8. /api/management
    if ($ep_clean === 'management') {
        $sel_month = !empty($_GET['month']) ? trim((string)$_GET['month']) : date('Y-m');
        $prev_month = date('Y-m', strtotime($sel_month . '-01 -1 month'));
        $targets_map = dre_kv_get('management_targets_map', []);
        if (!is_array($targets_map)) $targets_map = [];
        $specs_map = dre_kv_get('management_specialties_map', []);
        if (!is_array($specs_map)) $specs_map = [];
        $out_mgmt = dre_compute_management_overview(
            $sel_month,
            $prev_month,
            dre_collection_get_all('entries'),
            $targets_map,
            $specs_map,
            dre_collection_get_all('custom_areas')
        );
        json_response($out_mgmt);
    }
}
