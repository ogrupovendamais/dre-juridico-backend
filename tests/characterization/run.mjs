#!/usr/bin/env node
/**
 * Testes de CARACTERIZACAO do backend (web/proxy.php + web/db.php).
 *
 * Objetivo: congelar o comportamento externo ATUAL (status HTTP, content-type e corpo JSON)
 * para que a refatoracao seja provadamente neutra. Nao valida "o que deveria ser" e sim
 * "o que o sistema faz hoje" (inclusive comportamentos questionaveis, documentados nos snapshots).
 *
 * Seguranca: o codigo PHP e COPIADO para uma pasta temporaria (sem db_config.php, storage/,
 * *_data.json, *.sqlite). O servidor roda nessa copia com banco vazio proprio.
 * Nenhum dado real e lido ou escrito.
 *
 * Uso:
 *   node tests/characterization/run.mjs            # compara com o snapshot (exit 1 se divergir)
 *   node tests/characterization/run.mjs --update   # regrava o snapshot (so na Etapa 0 / mudanca intencional)
 *   WEB_DIR=<pasta> node ...                       # testa outra pasta de codigo (ex.: mutacao)
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildScenario } from './scenarios.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(process.env.WEB_DIR || path.join(HERE, '..', '..', 'web'));
const SNAPSHOT_FILE = path.join(HERE, 'snapshots', 'characterization.json');
const UPDATE = process.argv.includes('--update');

const VOLATILE_KEYS = new Set(['token', 'created_at', 'updated_at', 'updated_at_ms', 'server_now_ms', 'timestamp']);
const ID_RE = /\b(wl|pro|ct|st|cust|ent|pool|rec|inv|usr)-[0-9a-f]{13}\b/g;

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
      if (r.status) return;
    } catch {
      /* ainda subindo */
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Timeout aguardando php -S');
}

function createNormalizer() {
  const idMap = new Map();
  const counters = {};
  const mapId = (full) => {
    if (!idMap.has(full)) {
      const prefix = full.split('-')[0];
      counters[prefix] = (counters[prefix] || 0) + 1;
      idMap.set(full, `${prefix}#${counters[prefix]}`);
    }
    return idMap.get(full);
  };
  const norm = (value) => {
    if (Array.isArray(value)) return value.map(norm);
    if (value && typeof value === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(value)) {
        out[k.replace(ID_RE, mapId)] = VOLATILE_KEYS.has(k) ? '<VOLATILE>' : norm(v);
      }
      return out;
    }
    if (typeof value === 'string') return value.replace(ID_RE, mapId);
    return value;
  };
  return norm;
}

async function runAll(baseUrl) {
  const steps = buildScenario();
  const ctx = {};
  const norm = createNormalizer();
  const results = [];

  for (const step of steps) {
    const url = `${baseUrl}/proxy.php?endpoint=${step.path(ctx)}${step.query ? '&' + step.query : ''}`;
    const headers = {};
    let body;
    if (step.body) {
      body = JSON.stringify(step.body(ctx));
      headers['Content-Type'] = 'application/json';
    }
    if (step.auth) headers.Authorization = `Bearer ${ctx.token}`;

    const res = await fetch(url, { method: step.method, headers, body });
    const rawText = await res.text();
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = { __nonJson: rawText.slice(0, 500) };
    }
    if (step.save) step.save(parsed, ctx);

    results.push({
      step: step.name,
      request: `${step.method} ${step.path(ctx).replace(ID_RE, (m) => m)}${step.query ? '?' + step.query : ''}`,
      status: res.status,
      contentType: (res.headers.get('content-type') || '').toLowerCase(),
      body: norm(parsed),
    });
  }
  // A "request" contem ids reais gerados; normaliza apos o fim para manter snapshots estaveis.
  for (const r of results) r.request = norm({ r: r.request }).r;
  return results;
}

function diffReport(expected, actual) {
  const lines = [];
  const max = Math.max(expected.length, actual.length);
  for (let i = 0; i < max; i++) {
    const e = JSON.stringify(expected[i]);
    const a = JSON.stringify(actual[i]);
    if (e !== a) {
      lines.push(`\n[DIVERGE] passo #${i + 1}: ${actual[i]?.step || expected[i]?.step}`);
      lines.push(`  esperado: ${(e || 'ausente').slice(0, 1200)}`);
      lines.push(`  obtido  : ${(a || 'ausente').slice(0, 1200)}`);
    }
  }
  return lines.join('\n');
}

async function main() {
  if (!fs.existsSync(path.join(WEB_DIR, 'proxy.php'))) {
    console.error(`proxy.php nao encontrado em ${WEB_DIR}`);
    process.exit(2);
  }
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'dre-charact-'));
  const siteDir = path.join(tmpRoot, 'site');
  copyCodeOnly(WEB_DIR, siteDir);

  const port = await freePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const child = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', siteDir], { stdio: 'ignore' });
  let exitCode = 0;
  try {
    await waitReady(baseUrl, child);
    const actual = await runAll(baseUrl);

    if (UPDATE) {
      fs.mkdirSync(path.dirname(SNAPSHOT_FILE), { recursive: true });
      fs.writeFileSync(SNAPSHOT_FILE, JSON.stringify(actual, null, 2) + '\n', 'utf8');
      console.log(`Snapshot gravado: ${actual.length} passos -> ${path.relative(process.cwd(), SNAPSHOT_FILE)}`);
    } else {
      if (!fs.existsSync(SNAPSHOT_FILE)) {
        console.error('Snapshot inexistente. Rode com --update na primeira vez.');
        exitCode = 2;
      } else {
        const expected = JSON.parse(fs.readFileSync(SNAPSHOT_FILE, 'utf8'));
        const report = diffReport(expected, actual);
        if (report) {
          console.error(`FALHA: comportamento externo divergiu do snapshot.${report}`);
          exitCode = 1;
        } else {
          console.log(`OK: ${actual.length} passos identicos ao snapshot.`);
        }
      }
    }
  } catch (err) {
    console.error('ERRO NO RUNNER:', err);
    exitCode = 2;
  } finally {
    child.kill();
    try {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    } catch {
      /* Windows pode segurar o arquivo sqlite por instantes */
    }
  }
  process.exit(exitCode);
}

main();
