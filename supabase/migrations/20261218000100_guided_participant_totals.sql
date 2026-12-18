create or replace function public.get_guided_quiz_admin(p_session_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'status', s.status,
    'game', jsonb_build_object(
      'phase', case when s.status = 'closed' and s.guided_phase <> 'finished' then 'cancelled' else s.guided_phase end,
      'questionNumber', s.guided_question,
      'connected', participants.connected,
      'participants', participants.total,
      'answered', (select coalesce(sum(a.answer_count), 0) from public.quiz_answer_totals a
        where a.session_id = s.id and a.question_number = s.guided_question)
    ),
    'answerTotals', (select coalesce(jsonb_agg(jsonb_build_object('questionNumber', a.question_number,
        'letters', a.answer_letters, 'count', a.answer_count)), '[]') from public.quiz_answer_totals a
        where a.session_id = s.id and a.question_number = s.guided_question and s.guided_phase = 'revealed'),
    'results', (select coalesce(jsonb_agg(jsonb_build_object('serviceId', t.service_id, 'count', t.result_count)), '[]')
        from public.quiz_service_totals t where t.session_id = s.id and s.guided_phase = 'finished'),
    'total', (select coalesce(sum(t.result_count), 0) from public.quiz_service_totals t where t.session_id = s.id)
  ) from public.quiz_sessions s
  cross join lateral (
    select count(*) as total, count(*) filter (where t.last_seen_at > now() - interval '25 seconds') as connected
    from public.quiz_participant_tokens t
    where t.session_id = s.id
  ) participants
  where s.id = p_session_id and s.guided_phase is not null;
$$;
