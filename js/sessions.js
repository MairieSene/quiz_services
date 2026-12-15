(() => {
  'use strict';

  const config = window.SUPABASE_CONFIG || {};
  const configured = Boolean(config.url && config.publishableKey);
  const apiBase = configured ? `${config.url.replace(/\/$/, '')}/functions/v1` : '';

  async function call(name, body, signal) {
    if (!configured) throw new Error('Supabase n’est pas encore configuré. Ajoute l’URL du projet et la clé publishable dans js/supabase-config.js.');
    let response;
    try {
      response = await fetch(`${apiBase}/${name}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: config.publishableKey,
          Authorization: `Bearer ${config.publishableKey}`
        },
        body: JSON.stringify(body),
        signal
      });
    } catch {
      throw new Error('Connexion impossible. Vérifie ta connexion internet puis réessaie.');
    }
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(payload.error || 'La demande n’a pas abouti. Réessaie dans un instant.');
      error.status = response.status;
      throw error;
    }
    return payload;
  }

  function joinUrl(code) {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('session', code);
    return url.toString();
  }

  window.QuizSessions = Object.freeze({
    configured,
    create: () => call('create-session', { guided: true }),
    join: (code, participantToken, signal) => call('join-session', { code, participantToken, guided: true }, signal),
    gameState: ({ sessionId, participantToken }) => call('guided-quiz', { action: 'state', sessionId, participantToken }, AbortSignal.timeout(8_000)),
    gameVote: ({ sessionId, participantToken }, questionNumber, letters) => call('guided-quiz', {
      action: 'vote', sessionId, participantToken, questionNumber, letters,
    }, AbortSignal.timeout(8_000)),
    advance: ({ code, secret }, { phase, questionNumber }) => call('guided-quiz', {
      action: 'advance', code, adminSecret: secret, phase, questionNumber,
    }, AbortSignal.timeout(8_000)),
    vote: (sessionId, participantToken, answers) => call('submit-result', { sessionId, participantToken, answers }, AbortSignal.timeout(10_000)),
    submit: (sessionId, participantToken, serviceId, answers) => call('submit-result', { sessionId, participantToken, serviceId, answers }, AbortSignal.timeout(10_000)),
    results: (code, adminSecret) => call('admin-results', { code, adminSecret }, AbortSignal.timeout(10_000)),
    close: (code, adminSecret) => call('close-session', { code, adminSecret }),
    joinUrl
  });
})();
