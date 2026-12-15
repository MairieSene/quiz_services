import { authorizeAdmin } from '../_shared/admin.ts';
import { getCode, handleOptions, json, rateLimit, rest, restJson } from '../_shared/api.ts';

Deno.serve(async (req: Request) => {
  const options = handleOptions(req);
  if (options) return options;
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée.' }, 405);

  try {
    if (!await rateLimit(req, 'admin', 90, 60)) return json({ error: 'Trop d’actualisations. Réessaie dans une minute.' }, 429);
    const body = await req.json().catch(() => ({}));
    if (!getCode(body.code)) return json({ error: 'Accès admin invalide.' }, 401);
    const session = await authorizeAdmin(body.code, body.adminSecret);
    if (!session) return json({ error: 'Clé admin incorrecte.' }, 401);
    if (session.guided_phase) {
      const snapshot = await restJson('rpc/get_guided_quiz_admin', { method: 'POST', body: JSON.stringify({ p_session_id: session.id }) });
      return snapshot ? json(snapshot) : json({ error: 'Session introuvable.' }, 404);
    }

    const response = await rest(`quiz_sessions?id=eq.${session.id}&select=status,quiz_service_totals(service_id,result_count),quiz_answer_totals(question_number,answer_letters,answer_count)`);
    if (!response.ok) throw new Error(`Could not read aggregate results (${response.status}).`);
    const [snapshot] = await response.json() as Array<{
      status: 'active' | 'closed';
      quiz_service_totals: Array<{ service_id: string; result_count: number | string }>;
      quiz_answer_totals: Array<{ question_number: number; answer_letters: string; answer_count: number | string }>;
    }>;
    if (!snapshot) return json({ error: 'Session introuvable.' }, 404);
    const results = snapshot.quiz_service_totals.map((row) => ({ serviceId: row.service_id, count: Number(row.result_count) || 0 }));
    const total = results.reduce((sum, row) => sum + row.count, 0);
    const answerTotals = snapshot.quiz_answer_totals.map((row) => ({
      questionNumber: row.question_number,
      letters: row.answer_letters,
      count: Number(row.answer_count) || 0,
    }));
    return json({ status: snapshot.status, total, results, answerTotals });
  } catch (error) {
    console.error('admin-results failed:', error);
    return json({ error: 'Le tableau admin est temporairement indisponible.' }, 500);
  }
});
