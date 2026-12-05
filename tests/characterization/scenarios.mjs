/**
 * Roteiro (fluxo de negocio completo) usado pelos testes de caracterizacao.
 * Datas e valores sao fixos para o snapshot ser deterministico.
 * Cada passo: { name, method, path(ctx), query?, body?(ctx), auth?, save?(json, ctx) }
 */
const MONTH = '2026-12';

export function buildScenario() {
  return [
    // --- Saude e autenticacao ---
    { name: 'health', method: 'GET', path: () => 'health' },
    {
      name: 'login com credenciais invalidas (401)',
      method: 'POST',
      path: () => 'login',
      body: () => ({ email: 'x@y.com', password: 'senha-errada' }),
    },
    {
      name: 'login admin',
      method: 'POST',
      path: () => 'login',
      body: () => ({ email: 'ogrupovendamais@gmail.com', password: '@06130517Gvm' }),
      save: (j, ctx) => {
        ctx.token = j.token;
      },
    },
    { name: 'me autenticado', method: 'GET', path: () => 'me', auth: true },
    {
      // Documenta comportamento ATUAL: qualquer e-mail nao vazio obtem token no Time Studio.
      name: 'timestudio login com e-mail arbitrario (comportamento atual)',
      method: 'POST',
      path: () => 'timestudio/auth/login',
      body: () => ({ email: 'qualquer@exemplo.com', password: 'x' }),
    },

    // --- Cadastros ---
    {
      name: 'cliente POST',
      method: 'POST',
      path: () => 'customers',
      auth: true,
      body: () => ({ name: 'Cliente Teste', email: 'cliente@teste.com', phone: '11999990000', date: '2026-12-01' }),
      save: (j, ctx) => {
        ctx.customerId = j.id;
      },
    },
    { name: 'clientes GET', method: 'GET', path: () => 'customers', auth: true },
    {
      name: 'contrato POST',
      method: 'POST',
      path: () => 'contracts',
      auth: true,
      body: (ctx) => ({
        label: 'Contrato Teste',
        customer_id: ctx.customerId,
        signed_date: '2026-12-01',
        contract_value: 5000,
        fee_type: 'Fixo',
      }),
      save: (j, ctx) => {
        ctx.contractId = j.id;
        ctx.stageId = j.stages?.[0]?.id;
      },
    },
    { name: 'contratos GET', method: 'GET', path: () => 'contracts', auth: true },
    {
      name: 'profissional POST',
      method: 'POST',
      path: () => 'productivity/professionals',
      auth: true,
      body: () => ({ name: 'Adv Teste', hourly_cost: 120, role: 'Advogado(a) Associado(a)' }),
      save: (j, ctx) => {
        ctx.proId = j.id;
      },
    },
    { name: 'profissionais GET', method: 'GET', path: () => 'productivity/professionals', auth: true },

    // --- Apontamento de horas e consumo nos relatorios ---
    {
      name: 'worklog POST',
      method: 'POST',
      path: () => 'productivity/worklogs',
      auth: true,
      body: (ctx) => ({
        professional_id: ctx.proId,
        contract_id: ctx.contractId,
        date: '2026-12-04',
        minutes: 90,
        description: 'Apontamento de teste',
      }),
      save: (j, ctx) => {
        ctx.worklogId = j.id;
      },
    },
    { name: 'worklogs GET', method: 'GET', path: () => 'productivity/worklogs', auth: true },
    { name: 'timestudio approvals GET (historico timesheet)', method: 'GET', path: () => 'timestudio/approvals', auth: true },
    { name: 'timestudio me GET', method: 'GET', path: () => 'timestudio/me', auth: true },
    { name: 'productivity (horas e custo) GET', method: 'GET', path: () => 'productivity', query: `month=${MONTH}`, auth: true },
    { name: 'stage intelligence GET', method: 'GET', path: () => 'productivity/stages', query: `month=${MONTH}`, auth: true },

    // --- Planejamento / metas ---
    { name: 'planning GET (antes de capacidade)', method: 'GET', path: () => 'planning', query: `month=${MONTH}`, auth: true },
    {
      name: 'planning capacity POST',
      method: 'POST',
      path: () => 'planning/capacity',
      auth: true,
      body: (ctx) => ({ month: MONTH, professional_id: ctx.proId, available_minutes: 7200 }),
    },
    {
      name: 'planning overhead POST',
      method: 'POST',
      path: () => 'planning/overhead',
      auth: true,
      body: () => ({ month: MONTH, label: 'Software juridico', amount: '1000', basis: 'minutes_logged', source_note: 'teste' }),
    },
    { name: 'planning GET (depois)', method: 'GET', path: () => 'planning', query: `month=${MONTH}`, auth: true },
    {
      name: 'meta de faturamento POST',
      method: 'POST',
      path: () => 'management/targets',
      auth: true,
      body: () => ({ month: MONTH, revenue: '10000' }),
    },
    // Rota realmente usada pela aba Metas (app.js: api('/management?month=...')).
    { name: 'management GET (aba Metas)', method: 'GET', path: () => 'management', query: `month=${MONTH}`, auth: true },
    {
      name: 'especialidade do contrato POST',
      method: 'POST',
      path: (ctx) => `management/contracts/${ctx.contractId}/specialty`,
      auth: true,
      body: () => ({ specialty: 'Trabalhista' }),
    },
    { name: 'management GET (apos classificar especialidade)', method: 'GET', path: () => 'management', query: `month=${MONTH}`, auth: true },
    // Documenta alias legado: o catch-all "management/*" engole esta rota e devolve mensagem generica.
    { name: 'management/overview GET (alias legado engolido pelo catch-all)', method: 'GET', path: () => 'management/overview', query: `month=${MONTH}`, auth: true },

    // --- Lancamentos financeiros (CRUD) ---
    {
      name: 'entry POST',
      method: 'POST',
      path: () => 'entries',
      auth: true,
      body: (ctx) => ({
        data: '2026-12-03',
        descricao: 'Honorarios de teste',
        area: 'Trabalhista',
        tipo: 'receita',
        valor: 5000,
        contract_id: ctx.contractId,
      }),
      save: (j, ctx) => {
        ctx.entryId = j.id;
      },
    },
    { name: 'entries GET (apos criar)', method: 'GET', path: () => 'entries', auth: true },
    { name: 'management GET (com lancamento de receita)', method: 'GET', path: () => 'management', query: `month=${MONTH}`, auth: true },
    {
      name: 'entry PUT',
      method: 'PUT',
      path: (ctx) => `entries/${ctx.entryId}`,
      auth: true,
      body: () => ({ valor: 5500, descricao: 'Honorarios ajustados' }),
    },
    { name: 'entries GET (apos editar)', method: 'GET', path: () => 'entries', auth: true },
    { name: 'entry DELETE', method: 'DELETE', path: (ctx) => `entries/${ctx.entryId}`, auth: true },
    { name: 'entries GET (apos excluir)', method: 'GET', path: () => 'entries', auth: true },

    // --- Edicao de etapa e exclusao de apontamento ---
    {
      name: 'etapa PUT (orcar etapa)',
      method: 'PUT',
      path: (ctx) => `contracts/${ctx.contractId}/stages/${ctx.stageId}`,
      auth: true,
      body: () => ({ planned_hours: 20, status: 'concluida' }),
    },
    { name: 'stage intelligence GET (apos orcar)', method: 'GET', path: () => 'productivity/stages', query: `month=${MONTH}`, auth: true },
    { name: 'worklog DELETE', method: 'DELETE', path: (ctx) => `productivity/worklogs/${ctx.worklogId}`, auth: true },
    { name: 'worklogs GET (apos excluir)', method: 'GET', path: () => 'productivity/worklogs', auth: true },
    { name: 'approvals GET (apos excluir)', method: 'GET', path: () => 'timestudio/approvals', auth: true },

    // --- Encerramento de sessao ---
    { name: 'logout', method: 'POST', path: () => 'logout', auth: true, body: () => ({}) },
    { name: 'me apos logout (401)', method: 'GET', path: () => 'me', auth: true },
  ];
}
