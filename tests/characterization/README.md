# Testes de caracterização (Etapa 0 da refatoração)

Congelam o **comportamento externo atual** do backend (`web/proxy.php` + `web/db.php`):
status HTTP, `Content-Type` e corpo JSON de 40 passos de um fluxo completo
(login → cliente → contrato → profissional → apontamento → relatórios → planejamento → lançamentos → exclusões → logout).

## Como rodar (requer PHP 8 e Node 18+ no PATH, sem instalar nada)

```
node tests/characterization/run.mjs            # compara com o snapshot (exit 1 se algo mudou)
node tests/characterization/run.mjs --update   # regrava o snapshot (apenas em mudança INTENCIONAL)
```

## Segurança dos dados
O runner **copia só o código PHP** para uma pasta temporária (sem `db_config.php`, `storage/`,
`*_data.json`, `*.sqlite`) e sobe `php -S` nela com banco vazio. Nenhum dado real é lido ou escrito.

## Normalização
Ids gerados (`wl-…`, `ct-…`, `pro-…`) viram `wl#1`, `ct#1`… e campos voláteis
(`token`, `created_at`, `updated_at`, `server_now_ms`…) viram `<VOLATILE>`.

## Regra da refatoração
Cada etapa deve terminar com `node tests/characterization/run.mjs` → `OK` **sem** `--update`.
Se o snapshot precisar mudar, é mudança de comportamento (não é refatoração) e exige aprovação.

## Comportamentos atuais documentados no snapshot (não corrigidos de propósito)
- `timestudio/auth/login` devolve token para **qualquer e-mail não vazio**.
- `management/overview` é engolido pelo catch-all `management/*` e devolve só `{"ok":true,"message":"Meta financeira atualizada."}` (a aba Metas usa `/management`, que funciona).
