(() => {
  'use strict';

  const QUESTIONS = window.QUIZ_QUESTIONS;
  const SERVICES = window.QUIZ_SERVICES;
  const ADMIN_REFRESH_DELAY_MS = 10_000;
  const ANSWER_FEEDBACK_MS = 230;
  const $ = selector => document.querySelector(selector);
  const screens = {
    home: $('#screen-home'), created: $('#screen-session-created'), admin: $('#screen-admin'),
    quiz: $('#screen-quiz'), result: $('#screen-result')
  };
  const state = { index: 0, scores: emptyScores(), advanceTimer: null, result: null, session: null, admin: null, pollTimer: null, adminRequestInFlight: false };

  function emptyScores() { return Object.fromEntries(SERVICES.map(service => [service.id, 0])); }
  function shuffle(items, random = Math.random) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
  function addAnswer(scores, answer) {
    for (const serviceId of answer.serviceIds) scores[serviceId]++;
  }
  function rankServices(scores, random = Math.random) {
    // Le tri stable garde un ordre aléatoire entre services à égalité.
    return shuffle(SERVICES, random)
      .map(service => ({ service, score: scores[service.id] ?? 0 }))
      .sort((a, b) => b.score - a.score);
  }
  function setScreen(name) {
    window.clearTimeout(state.advanceTimer);
    state.advanceTimer = null;
    if (name !== 'admin') stopAdminPolling();
    for (const [key, screen] of Object.entries(screens)) {
      screen.hidden = key !== name;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (name !== 'quiz') {
      const headingId = screens[name].getAttribute('aria-labelledby');
      $(`#${headingId}`).focus({ preventScroll: true });
    }
  }
  function renderSessionQr(canvasSelector, messageSelector, code, width) {
    const canvas = $(canvasSelector);
    const message = $(messageSelector);
    canvas.hidden = true;
    message.textContent = '';
    if (!window.QRCode || !window.QRCode.toCanvas) {
      message.textContent = 'QR code indisponible. Le numéro reste utilisable.';
      return;
    }
    window.QRCode.toCanvas(canvas, window.QuizSessions.joinUrl(code), { width, margin: 2 }, error => {
      canvas.hidden = Boolean(error);
      message.textContent = error ? 'Le QR code ne peut pas être généré. Le numéro reste utilisable.' : '';
    });
  }
  function updateProgress() {
    $('#progress-fill').style.width = `${state.index / QUESTIONS.length * 100}%`;
    $('.progress-track').setAttribute('aria-valuenow', String(state.index));
  }
  function renderQuestion() {
    const question = QUESTIONS[state.index];
    $('#question-count').textContent = `Question ${state.index + 1} sur ${QUESTIONS.length}`;
    $('#question-title').textContent = question.question;
    updateProgress();
    const container = $('#answers');
    container.replaceChildren();
    shuffle(question.answers).forEach(answer => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'answer';
      button.textContent = answer.text;
      button.addEventListener('click', () => handleAnswer(answer, button), { once: true });
      container.append(button);
    });
    $('#question-title').focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
  function startGame() {
    state.index = 0;
    state.scores = emptyScores();
    state.result = null;
    $('#restart-button').hidden = Boolean(state.session);
    $('#session-submit-status').hidden = true;
    $('#retry-submit-button').hidden = true;
    setScreen('quiz');
    renderQuestion();
  }
  function handleAnswer(answer, selectedButton) {
    if (state.advanceTimer !== null) return;
    $('#answers').querySelectorAll('button').forEach(button => { button.disabled = true; });
    selectedButton.classList.add('is-selected');
    addAnswer(state.scores, answer);
    state.index++;
    updateProgress();
    state.advanceTimer = window.setTimeout(() => {
      state.advanceTimer = null;
      if (state.index === QUESTIONS.length) showResult();
      else renderQuestion();
    }, ANSWER_FEEDBACK_MS);
  }
  function showResult() {
    const topThree = rankServices(state.scores).slice(0, 3);
    state.result = topThree[0].service;
    renderResult(topThree);
    setScreen('result');
    if (state.session) submitSessionResult();
  }
  function renderResult(topThree) {
    $('#result-name').textContent = state.result.name;
    const today = new Date();
    const date = $('#certificate-date');
    date.textContent = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(today);
    date.dateTime = new Intl.DateTimeFormat('sv-SE').format(today);
    $('#result-ranking').replaceChildren(...topThree.map(({ service }) => {
      const item = document.createElement('li');
      item.textContent = service.name;
      return item;
    }));
  }

  async function submitSessionResult() {
    const status = $('#session-submit-status');
    const retry = $('#retry-submit-button');
    status.hidden = false;
    status.textContent = 'Envoi du résultat…';
    retry.hidden = true;
    try {
      await window.QuizSessions.submit(state.session.sessionId, state.session.participantToken, state.result.id);
      status.textContent = 'Résultat envoyé à l’organisateur.';
    } catch (error) {
      status.textContent = error.message;
      retry.hidden = false;
    }
  }

  function showMessage(selector, message) {
    const region = $(selector);
    const text = message || '';
    if (region.textContent !== text) region.textContent = text;
  }

  function stopAdminPolling() {
    if (state.pollTimer) window.clearTimeout(state.pollTimer);
    state.pollTimer = null;
  }

  function renderAdminResults(payload) {
    const region = $('#admin-results');
    const total = Number(payload.total) || 0;
    $('#admin-participant-count').textContent = String(total);
    const resultMap = new Map((payload.results || []).map(item => [item.serviceId, Number(item.count) || 0]));
    const legacyWithResults = Object.entries(window.QUIZ_LEGACY_SERVICE_LABELS)
      .filter(([id]) => resultMap.get(id) > 0)
      .map(([id, name]) => ({ id, name }));
    region.replaceChildren(...[...SERVICES, ...legacyWithResults].map(service => {
      const count = resultMap.get(service.id) || 0;
      const row = document.createElement('li');
      const name = document.createElement('span');
      const value = document.createElement('strong');
      const bar = document.createElement('div');
      const fill = document.createElement('span');
      row.className = 'admin-result';
      name.textContent = service.name;
      value.textContent = String(count);
      bar.className = 'admin-result__bar';
      bar.setAttribute('aria-hidden', 'true');
      fill.style.width = `${total ? Math.round(count / total * 100) : 0}%`;
      bar.append(fill);
      row.append(name, bar, value);
      return row;
    }));
    if (payload.status === 'closed') {
      showMessage('#admin-title', 'Résultats de la session');
      showMessage('#admin-status', 'Session terminée. Résultats disponibles pendant 30 jours après la clôture.');
      $('#close-session-button').hidden = true;
    } else {
      showMessage('#admin-title', 'Résultats en direct');
      showMessage('#admin-status', 'Mise à jour toutes les 10 secondes.');
    }
  }

  async function refreshAdminResults() {
    if (!state.admin || state.adminRequestInFlight || document.visibilityState === 'hidden') return null;
    state.adminRequestInFlight = true;
    try {
      const payload = await window.QuizSessions.results(state.admin.code, state.admin.secret);
      renderAdminResults(payload);
      if (payload.status === 'closed') {
        stopAdminPolling();
        return 'closed';
      }
      return 'active';
    } catch (error) {
      $('#admin-status').textContent = error.message;
      return 'active';
    } finally {
      state.adminRequestInFlight = false;
    }
  }

  function scheduleAdminRefresh() {
    stopAdminPolling();
    if (!state.admin || document.visibilityState === 'hidden') return;
    state.pollTimer = window.setTimeout(async () => {
      state.pollTimer = null;
      if (!state.admin) return;
      if (document.visibilityState === 'hidden') return;
      const status = await refreshAdminResults();
      if (state.admin && status !== 'closed') scheduleAdminRefresh();
    }, ADMIN_REFRESH_DELAY_MS);
  }

  function openAdmin(admin, initialPayload = null) {
    stopAdminPolling();
    state.admin = admin;
    $('#admin-session-code').textContent = admin.code;
    renderSessionQr('#admin-session-qr', '#admin-qr-message', admin.code, 360);
    $('#close-session-button').hidden = false;
    const url = new URL(window.location.href);
    url.search = '';
    url.searchParams.set('admin', admin.code);
    window.history.replaceState({}, '', url);
    if (initialPayload) {
      renderAdminResults(initialPayload);
    } else {
      $('#admin-title').textContent = 'Résultats en direct';
      showMessage('#admin-status', 'Chargement des résultats…');
      $('#admin-participant-count').textContent = '0';
      $('#admin-results').replaceChildren();
    }
    setScreen('admin');
    if (initialPayload) {
      if (initialPayload.status !== 'closed') scheduleAdminRefresh();
    } else {
      refreshAdminResults().then(status => {
        if (state.admin && status !== 'closed') scheduleAdminRefresh();
      });
    }
  }

  async function createSession() {
    showMessage('#home-message', 'Création de la session…');
    $('#create-session-button').disabled = true;
    try {
      const created = await window.QuizSessions.create();
      state.admin = { code: created.code, secret: created.adminSecret };
      sessionStorage.setItem(`quiz-admin:${created.code}`, created.adminSecret);
      const createdUrl = new URL(window.location.href);
      createdUrl.search = '';
      createdUrl.searchParams.set('admin', created.code);
      window.history.replaceState({}, '', createdUrl);
      $('#created-session-code').textContent = created.code;
      $('#created-admin-secret').textContent = created.adminSecret;
      $('#created-admin-secret').closest('details').open = false;
      showMessage('#copy-admin-status', '');
      renderSessionQr('#session-qr-canvas', '#session-qr-message', created.code, 480);
      showMessage('#home-message', '');
      setScreen('created');
    } catch (error) {
      showMessage('#home-message', error.message);
    } finally {
      $('#create-session-button').disabled = false;
    }
  }

  async function joinSession(event) {
    event.preventDefault();
    const code = $('#join-code').value.trim();
    const submitButton = $('#join-form button[type="submit"]');
    showMessage('#join-message', 'Vérification du numéro…');
    submitButton.disabled = true;
    try {
      const joined = await window.QuizSessions.join(code);
      state.session = { code, sessionId: joined.sessionId, participantToken: joined.participantToken };
      showMessage('#join-message', '');
      startGame();
    } catch (error) {
      showMessage('#join-message', error.message);
    } finally {
      submitButton.disabled = false;
    }
  }

  async function loginAdmin(event) {
    event.preventDefault();
    const code = $('#admin-login-code').value.trim();
    const secret = $('#admin-login-secret').value.trim();
    const submitButton = $('#admin-login-form button[type="submit"]');
    showMessage('#admin-login-message', 'Vérification de la clé d’accès…');
    submitButton.disabled = true;
    try {
      const initialPayload = await window.QuizSessions.results(code, secret);
      sessionStorage.setItem(`quiz-admin:${code}`, secret);
      $('#admin-login-secret').value = '';
      showMessage('#admin-login-message', '');
      openAdmin({ code, secret }, initialPayload);
    } catch (error) {
      showMessage('#admin-login-message', error.message);
    } finally {
      submitButton.disabled = false;
    }
  }
  function simulate(iterations = 10000, random = Math.random) {
    const count = Math.max(1, Math.floor(Number(iterations) || 1));
    const wins = new Map(SERVICES.map(service => [service.id, 0]));
    for (let game = 0; game < count; game++) {
      const scores = emptyScores();
      for (const { answers } of QUESTIONS) addAnswer(scores, answers[Math.floor(random() * answers.length)]);
      const winner = rankServices(scores, random)[0].service;
      wins.set(winner.id, wins.get(winner.id) + 1);
    }
    return SERVICES.map(service => ({ service: service.name, wins: wins.get(service.id), percent: Math.round(wins.get(service.id) / count * 10000) / 100 })).sort((a, b) => b.wins - a.wins);
  }
  function validateData() {
    const serviceIds = new Set(SERVICES.map(service => service.id));
    if (serviceIds.size !== 7 || SERVICES.length !== 7 || QUESTIONS.length !== 17) {
      throw new Error('Données du quiz incomplètes.');
    }
    for (const { question, answers } of QUESTIONS) {
      if (answers.length < 2 || new Set(answers.map(answer => answer.text)).size !== answers.length) {
        throw new Error(`Réponses invalides pour « ${question} ».`);
      }
      for (const answer of answers) {
        const ids = new Set(answer.serviceIds);
        if (!ids.size || ids.size !== answer.serviceIds.length || [...ids].some(id => !serviceIds.has(id))) {
          throw new Error(`Services invalides pour « ${answer.text} ».`);
        }
      }
    }
  }
  function setFormExpanded(button, form, expanded) {
    $(form).hidden = !expanded;
    $(button).setAttribute('aria-expanded', String(expanded));
  }
  function goHome(event) {
    event.preventDefault();
    const url = new URL(window.location.href);
    url.search = '';
    window.history.replaceState({}, '', url);
    state.session = null;
    state.admin = null;
    setScreen('home');
  }
  function bindEvents() {
    $('#start-button').addEventListener('click', () => { state.session = null; startGame(); });
    $('#restart-button').addEventListener('click', startGame);
    $('#quit-button').addEventListener('click', () => { state.session = null; setScreen('home'); });
    $('.wordmark').addEventListener('click', goHome);
    $('#print-button').addEventListener('click', () => window.print());
    $('#create-session-button').addEventListener('click', createSession);
    $('#show-join-button').addEventListener('click', () => {
      const expanded = $('#join-form').hidden;
      setFormExpanded('#show-join-button', '#join-form', expanded);
      if (expanded) {
        setFormExpanded('#show-admin-login-button', '#admin-login-form', false);
        $('#join-code').focus();
      }
    });
    $('#join-form').addEventListener('submit', joinSession);
    $('#show-admin-login-button').addEventListener('click', () => {
      const expanded = $('#admin-login-form').hidden;
      setFormExpanded('#show-admin-login-button', '#admin-login-form', expanded);
      if (expanded) {
        setFormExpanded('#show-join-button', '#join-form', false);
        $('#admin-login-code').focus();
      }
    });
    $('#admin-login-form').addEventListener('submit', loginAdmin);
    $('#open-admin-button').addEventListener('click', () => openAdmin(state.admin));
    document.addEventListener('visibilitychange', () => {
      if (!state.admin || screens.admin.hidden) return;
      if (document.visibilityState === 'hidden') {
        stopAdminPolling();
      } else {
        refreshAdminResults().then(status => {
          if (state.admin && status !== 'closed') scheduleAdminRefresh();
        });
      }
    });
    $('#close-session-button').addEventListener('click', async () => {
      if (!state.admin) return;
      $('#close-session-button').disabled = true;
      try {
        await window.QuizSessions.close(state.admin.code, state.admin.secret);
        await refreshAdminResults();
      } catch (error) {
        $('#admin-status').textContent = error.message;
      } finally {
        $('#close-session-button').disabled = false;
      }
    });
    $('#retry-submit-button').addEventListener('click', submitSessionResult);
    $('#copy-admin-secret').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText($('#created-admin-secret').textContent);
        showMessage('#copy-admin-status', 'Clé copiée.');
      } catch {
        showMessage('#copy-admin-status', 'Sélectionne la clé pour la copier manuellement.');
      }
    });
    document.querySelectorAll('[data-go-home]').forEach(button => button.addEventListener('click', goHome));
  }
  // Outil de développement : debugQuiz.simulate(10000)
  window.debugQuiz = Object.freeze({ simulate, selectQuestions: () => [...QUESTIONS], calculateResult: scores => rankServices(scores), questionCount: QUESTIONS.length, serviceCount: SERVICES.length });
  validateData();
  bindEvents();
  if (window.QuizSessions.configured) {
    const params = new URLSearchParams(window.location.search);
    const joinCode = params.get('session');
    const adminCode = params.get('admin');
    if (joinCode && /^\d{6}$/.test(joinCode)) {
      setFormExpanded('#show-join-button', '#join-form', true);
      $('#join-code').value = joinCode;
      $('#join-code').focus();
    }
    if (adminCode && /^\d{6}$/.test(adminCode)) {
      const secret = sessionStorage.getItem(`quiz-admin:${adminCode}`);
      if (secret) openAdmin({ code: adminCode, secret });
      else {
        setFormExpanded('#show-admin-login-button', '#admin-login-form', true);
        $('#admin-login-code').value = adminCode;
        $('#admin-login-secret').focus();
      }
    }
  } else {
    $('#home-message').textContent = 'Les sessions de groupe sont indisponibles pour le moment.';
    $('#create-session-button').disabled = true;
    $('#show-join-button').disabled = true;
    $('#show-admin-login-button').disabled = true;
  }
})();
