(() => {
  'use strict';

  const QUESTIONS = window.QUIZ_QUESTIONS;
  const SERVICES = window.QUIZ_SERVICES;
  const SESSION_REFRESH_DELAY_MS = 5_000;
  const SESSION_WAITING_TITLE = 'Le quiz va bientôt démarrer !';
  const ANSWER_FEEDBACK_MS = 230;
  const $ = selector => document.querySelector(selector);
  const screens = {
    home: $('#screen-home'), waiting: $('#screen-session-waiting'), admin: $('#screen-admin'),
    quiz: $('#screen-quiz'), result: $('#screen-result')
  };
  const state = {
    index: 0,
    scores: emptyScores(),
    answerChoices: {},
    advanceTimer: null,
    result: null,
    session: null,
    joinRequest: null,
    admin: null,
    pollTimer: null,
    adminRefresh: null,
    adminQuestions: null,
    playerTimer: null,
    refreshCountdown: null,
  };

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
    cancelJoin();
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
      canvas.style.removeProperty('width');
      canvas.style.removeProperty('height');
      canvas.hidden = Boolean(error);
      message.textContent = error ? 'Le QR code ne peut pas être généré. Le numéro reste utilisable.' : '';
    });
  }
  function updateProgress() {
    $('#progress-fill').style.width = `${state.index / QUESTIONS.length * 100}%`;
    $('.progress-track').setAttribute('aria-valuenow', String(state.index));
  }
  function questionIllustrationUrl(question) {
    return `assets/illustrations/questions/${question.illustration}.webp`;
  }
  function renderQuestion() {
    const question = QUESTIONS[state.index];
    $('#question-count').textContent = `Question ${state.index + 1} sur ${QUESTIONS.length}`;
    $('#question-title').textContent = question.question;
    const illustration = $('#question-illustration');
    illustration.hidden = !question.illustration;
    if (question.illustration) illustration.src = questionIllustrationUrl(question);
    else illustration.removeAttribute('src');
    const nextQuestion = QUESTIONS[state.index + 1];
    if (nextQuestion?.illustration) {
      const nextIllustration = new Image();
      nextIllustration.src = questionIllustrationUrl(nextQuestion);
    }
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
    state.answerChoices = {};
    state.result = null;
    $('#restart-button').hidden = Boolean(state.session);
    $('#session-submit-status').hidden = true;
    $('#retry-submit-button').hidden = true;
    showMessage('#guided-player-status', '');
    setScreen('quiz');
    renderQuestion();
  }
  function handleAnswer(answer, selectedButton) {
    if (state.session?.guided) {
      submitGuidedVote(state.session, answer, selectedButton);
      return;
    }
    if (state.advanceTimer !== null) return;
    $('#answers').querySelectorAll('button').forEach(button => { button.disabled = true; });
    selectedButton.classList.add('is-selected');
    addAnswer(state.scores, answer);
    state.index++;
    updateProgress();
    const finished = state.index === QUESTIONS.length;
    if (state.session) {
      state.answerChoices[state.index] = answer.letters;
      if (!finished) sendLiveAnswer(state.session, state.index, answer.letters);
    }
    if (finished) renderResult(rankServices(state.scores).slice(0, 3));
    state.advanceTimer = window.setTimeout(() => {
      state.advanceTimer = null;
      if (finished) showResult();
      else renderQuestion();
    }, ANSWER_FEEDBACK_MS);
  }
  function showResult() {
    setScreen('result');
    celebrateResult();
    if (state.session && !state.session.guided) submitSessionResult();
  }

  function showWaiting(title, message = '', classic = false) {
    showMessage('#session-waiting-title', title);
    showMessage('#waiting-session-status', message);
    $('#start-session-button').hidden = !classic;
    if (screens.waiting.hidden) setScreen('waiting');
  }

  function stopPlayerPolling() {
    if (state.playerTimer === null) return;
    window.clearTimeout(state.playerTimer);
    state.playerTimer = null;
    stopRefreshCountdown();
  }

  function renderGuidedPlayer(session, game) {
    const previous = session.game;
    const newQuestion = previous?.questionNumber !== game.questionNumber;
    if (newQuestion) session.voteError = '';
    session.game = { ...game, answered: game.answered || (!newQuestion && previous?.answered) };

    if (game.phase === 'waiting') {
      showWaiting(SESSION_WAITING_TITLE);
      return;
    }
    if (game.phase === 'cancelled' || game.phase === 'finished') {
      stopPlayerPolling();
      if (game.ranking?.length) {
        const topThree = game.ranking.slice(0, 3).map(id => ({ service: SERVICES.find(service => service.id === id) }));
        $('#restart-button').hidden = true;
        $('#session-submit-status').hidden = true;
        $('#retry-submit-button').hidden = true;
        renderResult(topThree);
        showResult();
      } else {
        showWaiting(game.phase === 'cancelled' ? 'La partie est terminée' : 'Quiz terminé',
          game.phase === 'finished' ? 'Aucune réponse enregistrée pour cette partie.' : '');
      }
      return;
    }

    if (newQuestion || screens.quiz.hidden) {
      state.index = game.questionNumber - 1;
      state.result = null;
      setScreen('quiz');
      renderQuestion();
    }
    updateGuidedPlayerControls(session);
  }

  function updateGuidedPlayerControls(session) {
    const { phase, questionNumber, answered } = session.game;
    const pending = session.sendingQuestion === questionNumber;
    $('#answers').querySelectorAll('button').forEach(button => { button.disabled = phase !== 'open' || answered || pending; });
    let message = session.voteError || '';
    if (phase === 'revealed') message = 'Question terminée. Attendez la suite.';
    else if (answered) message = 'Réponse enregistrée. Attendez la suite.';
    else if (pending) message = 'Envoi de la réponse…';
    showMessage('#guided-player-status', message);
  }

  function canPollPlayer(session) {
    return session?.guided && session === state.session && document.visibilityState !== 'hidden'
      && !['finished', 'cancelled'].includes(session.game?.phase);
  }

  function schedulePlayerPoll(session) {
    if (session !== state.session) return;
    stopPlayerPolling();
    if (canPollPlayer(session)) state.playerTimer = scheduleSessionRefresh(() => pollGuidedPlayer(session));
  }

  async function pollGuidedPlayer(session = state.session) {
    if (!canPollPlayer(session) || session.polling) return;
    session.polling = true;
    try {
      const game = await window.QuizSessions.gameState(session);
      if (session === state.session) renderGuidedPlayer(session, game);
    } catch (error) {
      if (session !== state.session) return;
      if (error.status === 401) {
        session.game = { phase: 'cancelled' };
        showWaiting('Connexion à la partie perdue', error.message);
      } else {
        showMessage(screens.waiting.hidden ? '#guided-player-status' : '#waiting-session-status', error.message);
      }
    } finally {
      session.polling = false;
      schedulePlayerPoll(session);
    }
  }

  async function submitGuidedVote(session, answer, button) {
    const { phase, questionNumber, answered } = session.game;
    if (phase !== 'open' || answered || session.sendingQuestion === questionNumber) return;
    session.sendingQuestion = questionNumber;
    session.voteError = '';
    button.classList.add('is-selected');
    updateGuidedPlayerControls(session);
    try {
      await window.QuizSessions.gameVote(session, questionNumber, answer.letters);
      if (session.game.questionNumber === questionNumber) session.game.answered = true;
    } catch (error) {
      if (session.game.questionNumber === questionNumber) {
        session.voteError = error.message;
        button.classList.remove('is-selected');
      }
    } finally {
      if (session.sendingQuestion === questionNumber) session.sendingQuestion = null;
      if (session === state.session && !screens.quiz.hidden && session.game.questionNumber === questionNumber) updateGuidedPlayerControls(session);
    }
  }
  function renderResult(topThree) {
    const date = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(new Date());
    const ranking = topThree.map(({ service }) => service.name);
    state.result = { ...topThree[0].service, date, runnersUp: ranking.slice(1) };
    $('#result-name').textContent = state.result.headline;
    $('#result-illustration').src = serviceArtwork(state.result.id);
    const { profile } = state.result;
    $('#result-profile').hidden = !profile;
    $('#result-placement').hidden = !profile?.placement;
    if (profile) {
      $('#result-likes').textContent = profile.likes;
      $('#result-dislikes').textContent = profile.dislikes;
      $('#result-talent').textContent = profile.talent;
      $('#result-placement-text').textContent = profile.placement ?? '';
    }
    showMessage('#pdf-status', '');
    $('#result-ranking').replaceChildren(...ranking.map(name => {
      const item = document.createElement('li');
      item.textContent = name;
      return item;
    }));
  }

  function celebrateResult() {
    const layer = $('#result-confetti');
    layer.replaceChildren();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !Element.prototype.animate) return;
    const { width, height } = layer.getBoundingClientRect();
    const shapes = ['', 'confetti-dot', 'confetti-ribbon'];

    for (let index = 0; index < 64; index++) {
      const direction = index % 2 === 0 ? 1 : -1;
      const travel = direction * width * (.18 + Math.random() * .68);
      const lift = -height * (.06 + Math.random() * .2);
      const fall = height * (.45 + Math.random() * .42);
      const spin = direction * (180 + Math.random() * 520);
      const piece = document.createElement('span');
      piece.className = shapes[index % shapes.length];
      if (index % 5 < 2) piece.classList.add('confetti-blue');
      piece.style.left = direction > 0 ? '12%' : '88%';
      layer.append(piece);

      const animation = piece.animate([
        { transform: 'translate(0, 0) scale(.5)', opacity: 0 },
        { transform: `translate(${travel * .42}px, ${lift}px) rotate(${spin * .3}deg)`, opacity: 1, offset: .24 },
        { opacity: 1, offset: .72 },
        { transform: `translate(${travel}px, ${fall}px) rotate(${spin}deg)`, opacity: 0 },
      ], {
        duration: 1450 + Math.random() * 650,
        delay: index * 6 + Math.random() * 100,
        fill: 'both',
      });
      animation.onfinish = () => piece.remove();
    }
  }

  async function saveResultPdf() {
    const button = $('#save-pdf-button');
    const result = state.result;
    if (!result || button.disabled) return;
    button.disabled = true;
    showMessage('#pdf-status', 'Préparation du PDF…');
    try {
      await window.downloadQuizCertificate(result, $('#result-illustration').src);
      if (state.result === result) showMessage('#pdf-status', 'Téléchargement lancé.');
    } catch (error) {
      console.error('Certificate export failed:', error);
      if (state.result === result) showMessage('#pdf-status', 'Le PDF n’a pas pu être enregistré. Réessaie.');
    } finally {
      button.disabled = false;
    }
  }

  async function sendLiveAnswer(session, questionNumber, letters) {
    session.pendingAnswers[questionNumber] = letters;
    const answers = { ...session.pendingAnswers };
    try {
      await window.QuizSessions.vote(session.sessionId, session.participantToken, answers);
      for (const number of Object.keys(answers)) delete session.pendingAnswers[number];
    } catch {
      // Le prochain envoi reprend les réponses en attente. L’envoi final reprend tout le quiz.
    }
  }

  async function submitSessionResult() {
    const status = $('#session-submit-status');
    const retry = $('#retry-submit-button');
    status.hidden = false;
    status.textContent = 'Envoi du résultat…';
    retry.hidden = true;
    try {
      await window.QuizSessions.submit(state.session.sessionId, state.session.participantToken, state.result.id, state.answerChoices);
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

  function serviceArtwork(serviceId) {
    return `assets/illustrations/results/${serviceId}.png`;
  }

  function stopRefreshCountdown() {
    window.clearInterval(state.refreshCountdown);
    state.refreshCountdown = null;
    $('#session-refresh-timer').hidden = true;
  }

  function scheduleSessionRefresh(refresh) {
    const timer = $('#session-refresh-timer');
    const fill = $('#session-refresh-fill');
    const deadline = performance.now() + SESSION_REFRESH_DELAY_MS;
    function updateCountdown() {
      const remaining = Math.max(0, deadline - performance.now());
      showMessage('#session-refresh-seconds', `${Math.ceil(remaining / 1000)} s`);
      fill.style.transform = `scaleX(${remaining / SESSION_REFRESH_DELAY_MS})`;
    }
    timer.hidden = false;
    updateCountdown();
    state.refreshCountdown = window.setInterval(updateCountdown, 100);
    return window.setTimeout(() => {
      window.clearInterval(state.refreshCountdown);
      state.refreshCountdown = null;
      showMessage('#session-refresh-seconds', '…');
      fill.style.transform = 'scaleX(0)';
      refresh();
    }, SESSION_REFRESH_DELAY_MS);
  }

  function stopAdminPolling() {
    if (state.pollTimer === null) return;
    window.clearTimeout(state.pollTimer);
    state.pollTimer = null;
    stopRefreshCountdown();
  }

  function setAdminView(view) {
    document.querySelectorAll('[data-admin-view]').forEach(button => {
      const selected = button.dataset.adminView === view;
      button.setAttribute('aria-pressed', String(selected));
      $(`#${button.getAttribute('aria-controls')}`).hidden = !selected;
    });
  }

  function adminLetter(letter) {
    const badge = document.createElement('span');
    badge.className = 'admin-letter';
    badge.dataset.letter = letter;
    badge.textContent = letter;
    return badge;
  }

  function buildAdminQuestions() {
    const questionTemplate = $('#admin-question-template').content.firstElementChild;
    const answerTemplate = $('#admin-answer-template').content.firstElementChild;
    const list = $('#admin-questions');
    return QUESTIONS.map(({ question, answers }, index) => {
      const card = questionTemplate.cloneNode(true);
      const heading = card.querySelector('h3');
      const rows = card.querySelector('.admin-question__answers');
      const waitingLabel = `Question ${index + 1} en attente de réponse`;
      heading.setAttribute('aria-label', waitingLabel);
      heading.querySelector('.admin-question__number').textContent = `${index + 1}. `;
      heading.querySelector('.admin-question__prompt').textContent = question;
      list.append(card);
      return {
        card,
        heading,
        waitingLabel,
        rows: answers.map(({ letters }) => {
          const row = answerTemplate.cloneNode(true);
          row.dataset.letter = letters[0];
          const label = row.querySelector('.admin-answer__letters');
          label.setAttribute('aria-hidden', 'true');
          label.append(...[...letters].map(adminLetter));
          rows.append(row);
          return {
            letters,
            row,
            count: 0,
            value: row.querySelector('.admin-answer__count'),
          };
        }),
      };
    });
  }

  function renderAdminQuestions(answerTotals, finished) {
    const available = Array.isArray(answerTotals);
    $('#admin-questions').hidden = !available;
    if (!available) {
      showMessage('#admin-questions-message', 'Les réponses par question ne sont pas encore disponibles pour cette session.');
      return;
    }

    const counts = new Map(answerTotals.map(({ questionNumber, letters, count }) => [`${questionNumber}:${letters}`, Number(count) || 0]));
    const animate = state.adminQuestions && !screens.admin.hidden && !$('#admin-view-questions').hidden
      && !window.matchMedia('(prefers-reduced-motion: reduce)').matches && Element.prototype.animate;
    state.adminQuestions ??= buildAdminQuestions();
    const questionTotals = state.adminQuestions.map(({ card, heading, waitingLabel, rows }, index) => {
      let total = 0;
      for (const answer of rows) {
        const { letters, row, value } = answer;
        const count = counts.get(`${index + 1}:${letters}`) || 0;
        total += count;
        if (value.textContent === String(count)) continue;
        value.textContent = count;
        row.setAttribute('aria-label', `${[...letters].join(' / ')} · ${count} ${count === 1 ? 'réponse' : 'réponses'}`);
        row.classList.toggle('has-votes', count > 0);
        if (animate && count > answer.count) {
          value.animate([
            { transform: 'scale(1)' },
            { transform: 'scale(1.35)', offset: .35 },
            { transform: 'scale(1)' },
          ], { duration: 500, easing: 'ease-out' });
        }
        answer.count = count;
      }
      card.classList.toggle('is-unanswered', total === 0);
      if (total > 0) heading.removeAttribute('aria-label');
      else if (!heading.hasAttribute('aria-label')) heading.setAttribute('aria-label', waitingLabel);
      return total;
    });
    showMessage('#admin-questions-message', finished > questionTotals.at(-1)
      ? 'Les participations enregistrées avec l’ancienne version du quiz figurent dans les résultats par service.'
      : '');
  }

  function renderServiceResults(payload) {
    const region = $('#admin-results');
    const total = Number(payload.total) || 0;
    showMessage('#admin-participant-label', payload.game ? 'Participants avec un résultat' : 'Participants ayant terminé');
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
      row.className = 'admin-result';
      name.className = 'admin-result__name';
      if (service.letter) {
        const icon = document.createElement('img');
        icon.className = 'admin-result__icon';
        icon.width = 120;
        icon.height = 120;
        icon.alt = '';
        icon.src = serviceArtwork(service.id);
        row.append(icon);
      }
      name.textContent = service.name;
      value.textContent = String(count);
      row.append(name, value);
      return row;
    }));
  }

  function renderGuidedAdmin(payload) {
    const game = payload.game;
    const previous = state.admin.game;
    state.admin.game = game;
    const finished = game.phase === 'finished';
    const cancelled = game.phase === 'cancelled';
    const waiting = game.phase === 'waiting';
    const revealed = game.phase === 'revealed';
    const question = QUESTIONS[game.questionNumber - 1];

    $('#admin-views').hidden = true;
    $('#admin-view-questions').hidden = true;
    $('#admin-view-services').hidden = !finished;
    $('#admin-guided').hidden = finished || cancelled;
    $('#admin-guided-invite').hidden = !waiting;
    $('#admin-session-details').hidden = waiting || finished || cancelled;
    $('#close-session-button').hidden = finished || cancelled;
    showMessage('#close-session-button', 'Interrompre la partie');
    state.admin.closed = finished || cancelled;
    if (finished || cancelled) {
      showMessage('#admin-title', finished ? 'Résultats de la partie' : 'Partie interrompue');
      showMessage('#admin-status', '');
      if (finished) renderServiceResults(payload);
      return;
    }

    const advance = $('#admin-guided-advance');
    advance.disabled = Boolean(state.admin.advancing);
    showMessage('#admin-title', 'Quiz en groupe');
    showMessage('#admin-status', waiting ? 'En attente du départ' : 'Partie en cours');
    showMessage('#admin-guided-step', waiting ? '' : `Question ${game.questionNumber} sur ${QUESTIONS.length}`);
    showMessage('#admin-guided-title', waiting ? 'Salle d’attente' : question.question);
    const participants = game.participants ?? Math.max(game.answered, game.connected);
    showMessage('#admin-guided-count', waiting
      ? `${game.connected} ${game.connected > 1 ? 'personnes connectées' : 'personne connectée'}`
      : `${game.answered} / ${participants} ${participants > 1 ? 'participants ont répondu' : 'participant a répondu'}`);
    showMessage('#admin-guided-advance', waiting ? 'Démarrer le quiz' : !revealed ? 'Clore la question'
      : game.questionNumber === QUESTIONS.length ? 'Afficher les résultats' : 'Question suivante');
    if (waiting && previous?.phase !== 'waiting') {
      renderSessionQr('#admin-invite-qr', '#admin-invite-qr-message', state.admin.code, 480);
    }

    const answers = $('#admin-guided-answers');
    answers.hidden = waiting;
    const newQuestion = previous?.questionNumber !== game.questionNumber;
    if (waiting || (!newQuestion && previous.phase === game.phase)) return;
    if (newQuestion) state.admin.guidedAnswers = shuffle(question.answers);

    const counts = new Map(payload.answerTotals.map(({ letters, count }) => [letters, count]));
    answers.replaceChildren(...state.admin.guidedAnswers.map(answer => {
      const item = document.createElement('li');
      item.className = 'admin-guided__answer';
      const text = document.createElement('span');
      text.textContent = answer.text;
      item.append(text);
      if (revealed) {
        const value = document.createElement('strong');
        value.textContent = counts.get(answer.letters) || 0;
        item.classList.add('is-revealed');
        item.append(value);
      }
      return item;
    }));
  }

  function renderAdminResults(payload) {
    if (payload.game) {
      renderGuidedAdmin(payload);
      return;
    }
    renderServiceResults(payload);
    renderAdminQuestions(payload.answerTotals, payload.total);
    if (payload.status === 'closed') {
      state.admin.closed = true;
      showMessage('#admin-title', 'Résultats de la session');
      showMessage('#admin-status', 'Session terminée.');
      $('#close-session-button').hidden = true;
    } else {
      showMessage('#admin-title', 'Résultats en direct');
      showMessage('#admin-status', `Mise à jour toutes les ${SESSION_REFRESH_DELAY_MS / 1000} secondes.`);
    }
  }

  function refreshAdminResults(admin) {
    if (!admin || admin !== state.admin || admin.closed || screens.admin.hidden || document.visibilityState === 'hidden') return;
    if (state.adminRefresh) return state.adminRefresh;
    const request = window.QuizSessions.results(admin.code, admin.secret)
      .then(payload => {
        if (state.admin === admin) renderAdminResults(payload);
      })
      .catch(error => {
        if (state.admin === admin) showMessage('#admin-status', error.message);
      })
      .finally(() => {
        if (state.adminRefresh === request) state.adminRefresh = null;
      });
    state.adminRefresh = request;
    return request;
  }

  async function updateAdmin(admin = state.admin) {
    await refreshAdminResults(admin);
    if (state.admin === admin) scheduleAdminRefresh();
  }

  function scheduleAdminRefresh() {
    stopAdminPolling();
    const admin = state.admin;
    if (!admin || admin.closed || screens.admin.hidden || document.visibilityState === 'hidden') return;
    if (!admin.advancing) state.pollTimer = scheduleSessionRefresh(() => updateAdmin(admin));
  }

  async function advanceGuidedAdmin() {
    const admin = state.admin;
    if (!admin?.game || admin.closed || admin.advancing) return;
    const game = admin.game;
    const button = $('#admin-guided-advance');
    admin.advancing = true;
    button.disabled = true;
    stopAdminPolling();
    let message = '';
    try {
      await window.QuizSessions.advance(admin, game);
    } catch (error) {
      message = error.message;
    } finally {
      await state.adminRefresh;
      admin.advancing = false;
      if (state.admin === admin) {
        await updateAdmin(admin);
        button.disabled = false;
        if (message) showMessage('#admin-status', message);
      }
    }
  }

  function openAdmin(admin, initialPayload = null) {
    stopAdminPolling();
    stopPlayerPolling();
    state.session = null;
    state.admin = admin;
    state.adminRefresh = null;
    state.adminQuestions = null;
    $('#admin-questions').replaceChildren();
    showMessage('#admin-questions-message', '');
    $('#admin-views').hidden = false;
    $('#admin-guided').hidden = true;
    setAdminView('questions');
    $('#admin-session-code').textContent = admin.code;
    $('#admin-session-details').hidden = false;
    $('#admin-session-details').open = false;
    renderSessionQr('#admin-session-qr', '#admin-qr-message', admin.code, 480);
    $('#admin-invite-code').textContent = admin.code;
    $('#admin-access-key').textContent = admin.secret;
    $('#admin-access-key').closest('details').open = false;
    showMessage('#copy-admin-status', '');
    $('#close-session-button').hidden = false;
    showMessage('#close-session-button', 'Terminer la session');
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
    if (initialPayload) scheduleAdminRefresh();
    else updateAdmin();
  }

  async function createSession() {
    cancelJoin();
    showMessage('#home-message', 'Création de la session…');
    $('#create-session-button').disabled = true;
    try {
      const created = await window.QuizSessions.create();
      sessionStorage.setItem(`quiz-admin:${created.code}`, created.adminSecret);
      showMessage('#home-message', '');
      openAdmin({ code: created.code, secret: created.adminSecret });
    } catch (error) {
      showMessage('#home-message', error.message);
    } finally {
      $('#create-session-button').disabled = false;
    }
  }

  function finishJoin() {
    state.joinRequest = null;
    $('#join-form button[type="submit"]').disabled = false;
  }

  function cancelJoin() {
    if (!state.joinRequest) return;
    state.joinRequest.abort();
    finishJoin();
    showMessage('#join-message', '');
  }

  async function joinSession(event) {
    event.preventDefault();
    if (state.joinRequest) return;
    const code = $('#join-code').value.trim();
    const request = new AbortController();
    state.joinRequest = request;
    const submitButton = $('#join-form button[type="submit"]');
    showMessage('#join-message', 'Vérification du numéro…');
    submitButton.disabled = true;
    let joined;
    try {
      joined = await window.QuizSessions.join(code, sessionStorage.getItem(`quiz-player:${code}`), request.signal);
    } catch (error) {
      if (!request.signal.aborted) showMessage('#join-message', error.message);
    } finally {
      if (!request.signal.aborted) finishJoin();
    }
    if (!joined || request.signal.aborted) return;
    const session = { code, sessionId: joined.sessionId, participantToken: joined.participantToken, guided: Boolean(joined.game), pendingAnswers: {} };
    state.session = session;
    showMessage('#join-message', '');
    $('#waiting-session-code').textContent = code;
    if (session.guided) {
      sessionStorage.setItem(`quiz-player:${code}`, session.participantToken);
      window.history.replaceState({}, '', window.QuizSessions.joinUrl(code));
      renderGuidedPlayer(session, joined.game);
      schedulePlayerPoll(session);
    } else {
      showWaiting(SESSION_WAITING_TITLE, '', true);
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
    const serviceLetters = SERVICES.map(service => service.letter).sort().join('');
    if (serviceIds.size !== 7 || serviceLetters !== 'ABCDEFG' || SERVICES.length !== 7 || QUESTIONS.length !== 21) {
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
    if (form === '#join-form' && !expanded) cancelJoin();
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
    stopPlayerPolling();
    setScreen('home');
  }
  function bindEvents() {
    $('#start-button').addEventListener('click', () => { state.session = null; startGame(); });
    $('#start-session-button').addEventListener('click', startGame);
    $('#restart-button').addEventListener('click', startGame);
    $('#quit-button').addEventListener('click', goHome);
    $('.wordmark').addEventListener('click', goHome);
    $('#save-pdf-button').addEventListener('click', saveResultPdf);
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
    $('#join-code').addEventListener('input', cancelJoin);
    $('#show-admin-login-button').addEventListener('click', () => {
      const expanded = $('#admin-login-form').hidden;
      setFormExpanded('#show-admin-login-button', '#admin-login-form', expanded);
      if (expanded) {
        setFormExpanded('#show-join-button', '#join-form', false);
        $('#admin-login-code').focus();
      }
    });
    $('#admin-login-form').addEventListener('submit', loginAdmin);
    $('#admin-guided-advance').addEventListener('click', advanceGuidedAdmin);
    document.querySelectorAll('[data-admin-view]').forEach(button => {
      button.addEventListener('click', () => setAdminView(button.dataset.adminView));
    });
    document.addEventListener('visibilitychange', () => {
      if (state.session?.guided) {
        if (document.visibilityState === 'hidden') stopPlayerPolling();
        else pollGuidedPlayer();
      }
      if (!state.admin || screens.admin.hidden) return;
      if (document.visibilityState === 'hidden') {
        stopAdminPolling();
      } else {
        updateAdmin();
      }
    });
    $('#close-session-button').addEventListener('click', async () => {
      const admin = state.admin;
      if (!admin) return;
      if (admin.game && !window.confirm('Interrompre la partie pour tous les participants ?')) return;
      $('#close-session-button').disabled = true;
      try {
        await window.QuizSessions.close(admin.code, admin.secret);
        await state.adminRefresh;
        if (state.admin === admin) await updateAdmin(admin);
      } catch (error) {
        if (state.admin === admin) showMessage('#admin-status', error.message);
      } finally {
        $('#close-session-button').disabled = false;
      }
    });
    $('#retry-submit-button').addEventListener('click', submitSessionResult);
    $('#copy-admin-secret').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText($('#admin-access-key').textContent);
        showMessage('#copy-admin-status', 'Clé copiée.');
      } catch {
        showMessage('#copy-admin-status', 'Sélectionne la clé pour la copier manuellement.');
      }
    });
  }
  // Outil de développement : debugQuiz.simulate(10000)
  window.debugQuiz = Object.freeze({ simulate, selectQuestions: () => [...QUESTIONS], calculateResult: scores => rankServices(scores), questionCount: QUESTIONS.length, serviceCount: SERVICES.length });
  validateData();
  bindEvents();
  if (window.QuizSessions.configured) {
    const params = new URLSearchParams(window.location.search);
    const joinCode = params.get('session');
    const adminCode = params.get('admin');
    if (adminCode && /^\d{6}$/.test(adminCode)) {
      const secret = sessionStorage.getItem(`quiz-admin:${adminCode}`);
      if (secret) openAdmin({ code: adminCode, secret });
      else {
        setFormExpanded('#show-admin-login-button', '#admin-login-form', true);
        $('#admin-login-code').value = adminCode;
        $('#admin-login-secret').focus();
      }
    } else if (joinCode && /^\d{6}$/.test(joinCode)) {
      setFormExpanded('#show-join-button', '#join-form', true);
      $('#join-code').value = joinCode;
      $('#join-form').requestSubmit();
    }
  } else {
    $('#home-message').textContent = 'Les sessions de groupe sont indisponibles pour le moment.';
    $('#create-session-button').disabled = true;
    $('#show-join-button').disabled = true;
    $('#show-admin-login-button').disabled = true;
  }
})();
