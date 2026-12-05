(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DRE_ApiClient = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const IDEM_PREFIX28 = 'dre_idem_v28_';

  function isGuardedFinancialRequest(method, url) {
    return method === 'POST' && (
      url === '/entries' ||
      url === '/bills' ||
      /\/bills\/[^/]+\/settle$/.test(url) ||
      url === '/bank/match' ||
      url === '/finance/close'
    );
  }

  function createApiClient(deps) {
    const cfg = deps || {};
    const getToken = typeof cfg.getToken === 'function' ? cfg.getToken : () => '';
    const getApiBase = typeof cfg.getApiBase === 'function' ? cfg.getApiBase : () => '';
    const onUnauthorized = typeof cfg.onUnauthorized === 'function' ? cfg.onUnauthorized : () => {};
    const sha256hex28 = typeof cfg.sha256hex28 === 'function'
      ? cfg.sha256hex28
      : (globalThis.DRE_CoreUtils && globalThis.DRE_CoreUtils.sha256hex28);
    const fetchFn = cfg.fetchImpl || ((...args) => globalThis.fetch(...args));
    const getStorage = () => cfg.storageImpl || globalThis.sessionStorage;
    const getCrypto = () => cfg.cryptoImpl || globalThis.crypto;

    // v2.8: apenas chave aleatoria + digest SHA-256 persistem durante a aba.
    const pendingFinancialRequests = new Map();

    function clearPendingFinancial28() {
      pendingFinancialRequests.clear();
      const storage = getStorage();
      if (!storage) return;
      for (let i = storage.length - 1; i >= 0; i--) {
        const k = storage.key(i);
        if (k && k.startsWith(IDEM_PREFIX28)) storage.removeItem(k);
      }
    }

    async function api(url, options = {}) {
      const token = getToken() || '';
      const method = (options.method || 'GET').toUpperCase();
      const guarded = isGuardedFinancialRequest(method, url);
      const storage = getStorage();
      const cryptoImpl = getCrypto();
      let storageKey = null;
      let idempotencyKey = null;

      if (guarded) {
        if (!cryptoImpl?.subtle || !cryptoImpl?.randomUUID || typeof sha256hex28 !== 'function') {
          throw new Error('Operacoes financeiras exigem HTTPS ou localhost para recuperacao segura.');
        }
        const digest = await sha256hex28(token + '\n' + method + '\n' + url + '\n' + (options.body || ''));
        storageKey = IDEM_PREFIX28 + digest;
        idempotencyKey = storage ? storage.getItem(storageKey) : null;
        if (!idempotencyKey) {
          idempotencyKey = 'pwa_' + cryptoImpl.randomUUID().replace(/-/g, '');
          if (storage) storage.setItem(storageKey, idempotencyKey);
        }
        pendingFinancialRequests.set(storageKey, idempotencyKey);
        options = {
          ...options,
          headers: {
            ...(options.headers || {}),
            'Idempotency-Key': options.headers?.['Idempotency-Key'] || idempotencyKey
          }
        };
      }

      let response;
      const apiBase = getApiBase() || '';
      try {
        response = await fetchFn(apiBase + '/api' + url, {
          ...options,
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: 'Bearer ' + token } : {}),
            ...(options.headers || {})
          }
        });
      } catch (error) {
        throw new Error('Falha de conexao. Repita a mesma operacao com os mesmos dados, mesmo apos recarregar esta aba, para verificar o resultado.');
      }

      // Falhas 5xx/502/504 sao indeterminadas: preservar chave para reenvio seguro.
      if (!response.ok) {
        if (storageKey && response.status >= 400 && response.status < 500) {
          if (storage) storage.removeItem(storageKey);
          pendingFinancialRequests.delete(storageKey);
        }
        const j = await response.json().catch(() => ({}));
        if (response.status === 401 && url !== '/login') onUnauthorized();
        const defaultMsg = response.status === 401
          ? 'E-mail ou senha incorretos. Verifique suas credenciais.'
          : (response.status === 429
            ? 'Muitas tentativas. Aguarde alguns instantes.'
            : (response.status >= 500
              ? 'Servidor temporariamente indisponível. Tente novamente em instantes.'
              : 'Falha na operação.'));
        throw new Error(typeof j.detail === 'string' && j.detail ? j.detail : defaultMsg);
      }

      if (storageKey) {
        if (storage) storage.removeItem(storageKey);
        pendingFinancialRequests.delete(storageKey);
      }

      let rawText = '';
      try {
        rawText = await response.text();
      } catch (textErr) {
        rawText = '';
      }
      if (!rawText || !rawText.trim()) {
        return {};
      }
      try {
        return JSON.parse(rawText);
      } catch (jsonErr) {
        console.warn('Resposta não-JSON de ' + url + ':', rawText.slice(0, 100));
        return {};
      }
    }

    return {
      api: api,
      clearPendingFinancial28: clearPendingFinancial28,
      _pendingFinancialRequests: pendingFinancialRequests
    };
  }

  return {
    IDEM_PREFIX28: IDEM_PREFIX28,
    isGuardedFinancialRequest: isGuardedFinancialRequest,
    createApiClient: createApiClient
  };
}));
