import { getCode, handleOptions, json, randomToken, rateLimit, rest, restJson, sha256 } from '../_shared/api.ts';

Deno.serve(async (req: Request) => {
  const options = handleOptions(req);
  if (options) return options;
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée.' }, 405);

  try {
    if (!await rateLimit(req, 'join', 150, 600)) return json({ error: 'Trop de tentatives de connexion. Réessaie dans quelques minutes.' }, 429);
    const body = await req.json().catch(() => null) || {};
    const code = getCode(body.code);
    if (!code) return json({ error: 'Saisis un numéro de session à 6 chiffres.' }, 400);

    const response = await rest(`quiz_sessions?code=eq.${code}&select=id,expires_at,status,guided_phase`);
    if (!response.ok) throw new Error(`Session lookup failed (${response.status}).`);
    const [session] = await response.json();
    if (session?.guided_phase && body.guided !== true) return json({ error: 'Actualise la page du quiz pour rejoindre cette partie.' }, 409);
    if (session?.guided_phase && typeof body.participantToken === 'string' && /^[A-Za-z0-9_-]{43}$/.test(body.participantToken)) {
      const game = await restJson('rpc/get_guided_quiz_state', {
        method: 'POST', body: JSON.stringify({ p_session_id: session.id, p_token_hash: await sha256(body.participantToken) }),
      });
      if (game) return json({ sessionId: session.id, participantToken: body.participantToken, game });
    }
    if (!session || session.status !== 'active' || new Date(session.expires_at).getTime() <= Date.now()) {
      return json({ error: 'Numéro incorrect ou session terminée.' }, 404);
    }

    const participantToken = randomToken(32);
    const tokenHash = await sha256(participantToken);
    const tokenResponse = await rest('rpc/issue_quiz_participant_token', {
      method: 'POST',
      body: JSON.stringify({ p_session_id: session.id, p_token_hash: tokenHash }),
    });
    if (!tokenResponse.ok) throw new Error(`Could not issue participant token (${tokenResponse.status}).`);
    const tokenResult = await tokenResponse.json();
    if (!tokenResult.accepted) return json({ error: 'Cette session vient de se terminer.' }, 410);
    const game = session.guided_phase ? await restJson('rpc/get_guided_quiz_state', {
      method: 'POST', body: JSON.stringify({ p_session_id: session.id, p_token_hash: tokenHash }),
    }) : null;
    if (session.guided_phase && !game) return json({ error: 'Cette session vient de se terminer.' }, 410);
    return json({ sessionId: session.id, participantToken, game });
  } catch (error) {
    console.error('join-session failed:', error);
    return json({ error: 'La session n’a pas pu être rejointe. Réessaie.' }, 500);
  }
});
