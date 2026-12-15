import { authorizeAdmin } from '../_shared/admin.ts';
import { getCode, handleOptions, json, rateLimit, restJson, sha256 } from '../_shared/api.ts';

Deno.serve(async (req: Request) => {
  const options = handleOptions(req);
  if (options) return options;
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée.' }, 405);

  try {
    const body = await req.json().catch(() => null) || {};
    if (body.action === 'advance') {
      if (!getCode(body.code) || !['waiting', 'open', 'revealed'].includes(body.phase)
        || !Number.isInteger(body.questionNumber) || body.questionNumber < 0 || body.questionNumber > 21) {
        return json({ error: 'Commande de partie invalide.' }, 400);
      }
      if (!await rateLimit(req, 'admin', 90, 60)) return json({ error: 'Trop d’actualisations. Réessaie dans une minute.' }, 429);
      const session = await authorizeAdmin(body.code, body.adminSecret);
      if (!session) return json({ error: 'Clé admin incorrecte.' }, 401);
      const advanced = await restJson<boolean>('rpc/advance_guided_quiz', {
        method: 'POST', body: JSON.stringify({ p_session_id: session.id, p_phase: body.phase, p_question: body.questionNumber }),
      });
      return advanced ? json({ ok: true }) : json({ error: 'La partie a déjà changé d’étape.' }, 409);
    }

    if (typeof body.sessionId !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.sessionId)
      || typeof body.participantToken !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(body.participantToken)) {
      return json({ error: 'Connexion à la partie invalide.' }, 401);
    }
    const credentials = { p_session_id: body.sessionId, p_token_hash: await sha256(body.participantToken) };
    if (body.action === 'state') {
      const game = await restJson('rpc/get_guided_quiz_state', { method: 'POST', body: JSON.stringify(credentials) });
      return game ? json(game) : json({ error: 'Ton accès a expiré. Rejoins à nouveau la session.' }, 401);
    }
    if (body.action !== 'vote' || !Number.isInteger(body.questionNumber) || body.questionNumber < 1 || body.questionNumber > 21
      || typeof body.letters !== 'string' || !/^[A-G]{1,7}$/.test(body.letters)) {
      return json({ error: 'La réponse est invalide.' }, 400);
    }
    const vote = await restJson<{accepted: boolean; reason?: string}>('rpc/record_guided_quiz_vote', {
      method: 'POST', body: JSON.stringify({ ...credentials, p_question: body.questionNumber, p_letters: body.letters }),
    });
    if (vote.accepted) return json({ ok: true });
    if (vote.reason === 'question_closed') return json({ error: 'Cette question est terminée.' }, 409);
    if (vote.reason === 'invalid_token') return json({ error: 'Ton accès a expiré. Rejoins à nouveau la session.' }, 401);
    return json({ error: 'La réponse est invalide.' }, 400);
  } catch (error) {
    console.error('guided-quiz failed:', error);
    return json({ error: 'Connexion à la partie indisponible. Réessaie dans un instant.' }, 500);
  }
});
