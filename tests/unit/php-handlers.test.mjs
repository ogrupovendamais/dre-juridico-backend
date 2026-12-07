import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(HERE, '..', '..', 'web');

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

function copyCodeOnly(srcDir, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  const allowedJson = new Set(['dre_groups.json', 'operation_natures.json']);
  for (const name of fs.readdirSync(srcDir)) {
    const full = path.join(srcDir, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) {
      if (name === 'lib' || name === 'handlers') {
        const subDest = path.join(destDir, name);
        fs.mkdirSync(subDest, { recursive: true });
        for (const sf of fs.readdirSync(full)) {
          if (sf.endsWith('.php')) fs.copyFileSync(path.join(full, sf), path.join(subDest, sf));
        }
      }
      continue;
    }
    if (!st.isFile()) continue;
    const isPhp = name.endsWith('.php') && name !== 'db_config.php';
    if (isPhp || allowedJson.has(name)) fs.copyFileSync(full, path.join(destDir, name));
  }
}

async function waitReady(baseUrl, child) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error('php -S terminou antes de ficar pronto');
    try {
      const r = await fetch(`${baseUrl}/proxy.php?endpoint=health`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Timeout esperando php -S');
}

async function apiReq(baseUrl, endpoint, { method = 'GET', token, body } = {}) {
  const headers = {};
  let payload;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}/proxy.php?endpoint=${endpoint}`, { method, headers, body: payload });
  const text = await res.text();
  return { status: res.status, json: JSON.parse(text) };
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dre-handlers-test-'));
copyCodeOnly(WEB_DIR, tmpDir);
const port = await freePort();
const baseUrl = `http://127.0.0.1:${port}`;
const php = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', tmpDir], { stdio: 'ignore' });

try {
  await waitReady(baseUrl, php);

  // Login admin
  const login = await apiReq(baseUrl, 'login', {
    method: 'POST',
    body: { email: 'ogrupovendamais@gmail.com', password: '@06130517Gvm' }
  });
  assert.equal(login.status, 200);
  const token = login.json.token;
  assert.ok(token);

  // 1. POST /api/entries + PUT /api/entries/{id} (update & upsert)
  const e1 = await apiReq(baseUrl, 'entries', {
    method: 'POST',
    token,
    body: { data: '2026-12-05', descricao: 'Honorários Mensais', tipo: 'receita', valor: 10000, area: 'Cível' }
  });
  assert.equal(e1.status, 201);

  const e2 = await apiReq(baseUrl, 'entries', {
    method: 'POST',
    token,
    body: { data: '2026-12-06', descricao: 'Marketing Digital Ads', tipo: 'despesa', valor: 1200, area: 'Marketing' }
  });
  assert.equal(e2.status, 201);

  const e3 = await apiReq(baseUrl, 'entries', {
    method: 'POST',
    token,
    body: { data: '2026-12-07', descricao: 'Energia elétrica', tipo: 'despesa', valor: 350, area: 'Admin' }
  });
  assert.equal(e3.status, 201);

  const upd = await apiReq(baseUrl, `entries/${encodeURIComponent(e1.json.id)}`, {
    method: 'PUT',
    token,
    body: { valor: 12000 }
  });
  assert.equal(upd.status, 200);
  assert.equal(upd.json.ok, true);

  const upsert = await apiReq(baseUrl, 'entries/ent-upsert-1', {
    method: 'PUT',
    token,
    body: { data: '2026-12-08', descricao: 'Software Jurídico', tipo: 'despesa', valor: 400 }
  });
  assert.equal(upsert.status, 200);

  // 2. GET /api/dre/complete e alinhamento com GET /api/dre/items
  const dre = await apiReq(baseUrl, 'dre/complete&month=2026-12', { token });
  assert.equal(dre.status, 200);
  assert.equal(dre.json.dre.receita_bruta, 12000);
  assert.equal(dre.json.dre.despesas_operacionais.comerciais_oab, 1200);
  assert.equal(dre.json.dre.despesas_operacionais.administrativas, 350);
  assert.equal(dre.json.dre.despesas_operacionais.tecnologicas, 400);

  const g05 = await apiReq(baseUrl, 'dre/items&group=G05&month=2026-12', { token });
  assert.equal(g05.status, 200);
  assert.equal(g05.json.items.length, 1);
  assert.equal(g05.json.items[0].amount, 350);

  const g06 = await apiReq(baseUrl, 'dre/items&group=G06&month=2026-12', { token });
  assert.equal(g06.status, 200);
  assert.equal(g06.json.items.length, 1);
  assert.equal(g06.json.items[0].amount, 1200);

  // 3. POST /api/bank/import (BR 1.250,50 e EN 1250.50 -> ambos 125050 centavos)
  const form = new FormData();
  const csvBlob = new Blob([
    'Data;Descricao;Valor\n2026-12-05;Pix Recebido BR;1.250,50\n2026-12-06;TED Recebida EN;1250.50\n'
  ], { type: 'text/csv' });
  form.append('file', csvBlob, 'extrato.csv');
  const impRes = await fetch(`${baseUrl}/proxy.php?endpoint=bank/import`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form
  });
  assert.equal(impRes.status, 200);
  const impJson = await impRes.json();
  assert.equal(impJson.inserted, 2);

  const stmts = await apiReq(baseUrl, 'bank/rows', { token });
  assert.equal(stmts.status, 200);
  assert.equal(stmts.json.length, 2);
  assert.equal(stmts.json[0].cents, 125050);
  assert.equal(stmts.json[1].cents, 125050);

  // 4. POST /api/timestudio/entries/sync idempotência
  const syncPayload = {
    entries: [{
      idempotency_key: 'idem-sync-001',
      contract_id: 'ct-001',
      work_date: '2026-12-05',
      minutes: 45,
      description: 'Audiência'
    }]
  };
  const s1 = await apiReq(baseUrl, 'timestudio/entries/sync', { method: 'POST', token, body: syncPayload });
  const s2 = await apiReq(baseUrl, 'timestudio/entries/sync', { method: 'POST', token, body: syncPayload });
  assert.equal(s1.status, 200);
  assert.equal(s2.status, 200);
  assert.equal(s1.json.synced[0].id, s2.json.synced[0].id);

  const wls = await apiReq(baseUrl, 'productivity/worklogs', { token });
  assert.equal(wls.status, 200);
  assert.equal(wls.json.length, 1);

  // 5. POST /api/operation-natures + subcategories + /api/areas
  const natPost = await apiReq(baseUrl, 'operation-natures', {
    method: 'POST',
    token,
    body: { group_id: 'G05', operation_type: 'despesa', code: '05.98', name: 'Natureza Teste Contrato', description: 'Teste' }
  });
  assert.equal(natPost.status, 201);
  assert.ok(natPost.json.id && natPost.json.id.startsWith('NAT_'));

  const natList = await apiReq(baseUrl, 'operation-natures&only_active=false', { token });
  assert.equal(natList.status, 200);
  assert.ok(natList.json.some(n => n.id === natPost.json.id && n.code === '05.98'));

  const subPost = await apiReq(baseUrl, `operation-natures/${encodeURIComponent(natPost.json.id)}/subcategories`, {
    method: 'POST',
    token,
    body: { name: 'Subcategoria Contrato' }
  });
  assert.equal(subPost.status, 201);
  assert.ok(subPost.json.id && subPost.json.id.startsWith('SUB_'));

  const areaPost = await apiReq(baseUrl, 'areas', { method: 'POST', token, body: { name: 'Direito Espacial' } });
  assert.equal(areaPost.status, 201);
  const areaDup = await apiReq(baseUrl, 'areas', { method: 'POST', token, body: { name: 'Cível' } });
  assert.equal(areaDup.status, 409);

  console.log('OK: php-handlers contract tests passed (5 suites)');
} finally {
  php.kill('SIGKILL');
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
