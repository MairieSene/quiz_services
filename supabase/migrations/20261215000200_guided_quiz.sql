alter table public.quiz_sessions
  add column guided_phase text check (guided_phase in ('waiting', 'open', 'revealed', 'finished')),
  add column guided_question integer not null default 0 check (guided_question between 0 and 21);

alter table public.quiz_participant_tokens
  add column last_seen_at timestamptz not null default now(),
  add column guided_scores integer[] not null default '{0,0,0,0,0,0,0}';

-- Preserve the classic endpoints while keeping guided votes behind the round checks.
alter function public.record_quiz_result(uuid, text, text) rename to record_classic_quiz_result;
alter function public.record_quiz_answers(uuid, text, jsonb, text) rename to record_classic_quiz_answers;

create function public.record_quiz_result(p_session_id uuid, p_token_hash text, p_service_id text)
returns jsonb language sql security definer set search_path = '' as $$
  select case when exists (select from public.quiz_sessions where id = p_session_id and guided_phase is not null)
    then jsonb_build_object('accepted', false, 'reason', 'guided_session')
    else public.record_classic_quiz_result(p_session_id, p_token_hash, p_service_id) end;
$$;

create function public.record_quiz_answers(p_session_id uuid, p_token_hash text, p_answers jsonb, p_service_id text default null)
returns jsonb language sql security definer set search_path = '' as $$
  select case when exists (select from public.quiz_sessions where id = p_session_id and guided_phase is not null)
    then jsonb_build_object('accepted', false, 'reason', 'guided_session')
    else public.record_classic_quiz_answers(p_session_id, p_token_hash, p_answers, p_service_id) end;
$$;

create function public.rank_guided_quiz(p_scores integer[], p_token_hash text)
returns text[] language sql immutable set search_path = '' as $$
  select array_agg(service_id order by score desc, md5(p_token_hash || service_id))
  from unnest(p_scores, array['animation-education', 'social', 'police-municipale',
    'services-techniques', 'conseil-population', 'administration', 'pas-fait-pour-la-mairie']) as scores(score, service_id);
$$;

create function public.get_guided_quiz_state(p_session_id uuid, p_token_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_session public.quiz_sessions%rowtype;
  v_token public.quiz_participant_tokens%rowtype;
begin
  select * into v_session from public.quiz_sessions where id = p_session_id;
  if not found or v_session.guided_phase is null then return null; end if;
  if v_session.guided_phase <> 'finished' and (v_session.status <> 'active' or v_session.expires_at <= now()) then
    return jsonb_build_object('phase', 'cancelled', 'questionNumber', v_session.guided_question);
  end if;

  select * into v_token from public.quiz_participant_tokens
  where session_id = p_session_id and token_hash = p_token_hash and expires_at > now();
  if not found then return null; end if;

  if v_session.guided_phase <> 'finished' and v_token.last_seen_at < now() - interval '10 seconds' then
    update public.quiz_participant_tokens set last_seen_at = now()
    where session_id = p_session_id and token_hash = p_token_hash and last_seen_at < now() - interval '10 seconds';
  end if;

  return jsonb_build_object(
    'phase', v_session.guided_phase, 'questionNumber', v_session.guided_question,
    'answered', v_session.guided_question = any(v_token.answered_questions),
    'ranking', case when v_session.guided_phase = 'finished' and cardinality(v_token.answered_questions) > 0
      then public.rank_guided_quiz(v_token.guided_scores, p_token_hash) else null end
  );
end;
$$;

create function public.record_guided_quiz_vote(p_session_id uuid, p_token_hash text, p_question integer, p_letters text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_session public.quiz_sessions%rowtype;
  v_token public.quiz_participant_tokens%rowtype;
  v_result jsonb;
begin
  select * into v_session from public.quiz_sessions where id = p_session_id for update;
  if not found or v_session.guided_phase is null then
    return jsonb_build_object('accepted', false, 'reason', 'invalid_session');
  end if;
  select * into v_token from public.quiz_participant_tokens
  where session_id = p_session_id and token_hash = p_token_hash and expires_at > now() for update;
  if not found then return jsonb_build_object('accepted', false, 'reason', 'invalid_token'); end if;
  if p_question = any(v_token.answered_questions) then return jsonb_build_object('accepted', true); end if;
  if v_session.status <> 'active' or v_session.expires_at <= now() or v_session.guided_phase <> 'open'
    or v_session.guided_question is distinct from p_question then
    return jsonb_build_object('accepted', false, 'reason', 'question_closed');
  end if;

  v_result := public.record_classic_quiz_answers(p_session_id, p_token_hash, jsonb_build_object(p_question::text, p_letters), null);
  if (v_result->>'accepted')::boolean then
    update public.quiz_participant_tokens set guided_scores = array(
      select score + (strpos(p_letters, chr(64 + letter_index::integer)) > 0)::integer
      from unnest(v_token.guided_scores) with ordinality as scores(score, letter_index)
      order by letter_index
    ), last_seen_at = now() where session_id = p_session_id and token_hash = p_token_hash;
  end if;
  return v_result;
end;
$$;

create function public.advance_guided_quiz(p_session_id uuid, p_phase text, p_question integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_session public.quiz_sessions%rowtype;
begin
  select * into v_session from public.quiz_sessions where id = p_session_id for update;
  if not found or v_session.status <> 'active' or v_session.expires_at <= now() or v_session.guided_phase is null
    or v_session.guided_phase is distinct from p_phase or v_session.guided_question is distinct from p_question then
    return false;
  end if;

  if v_session.guided_phase = 'open' then
    update public.quiz_sessions set guided_phase = 'revealed' where id = p_session_id;
  elsif v_session.guided_question < 21 then
    update public.quiz_sessions set guided_phase = 'open', guided_question = guided_question + 1 where id = p_session_id;
  else
    insert into public.quiz_service_totals (session_id, service_id, result_count)
    select p_session_id, winner, count(*)
    from public.quiz_participant_tokens
    cross join lateral (select (public.rank_guided_quiz(guided_scores, token_hash))[1] as winner) result
    where session_id = p_session_id and cardinality(answered_questions) > 0
    group by winner;
    update public.quiz_sessions set guided_phase = 'finished', status = 'closed', closed_at = now() where id = p_session_id;
  end if;
  return true;
end;
$$;

create function public.get_guided_quiz_admin(p_session_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'status', s.status,
    'game', jsonb_build_object(
      'phase', case when s.status = 'closed' and s.guided_phase <> 'finished' then 'cancelled' else s.guided_phase end,
      'questionNumber', s.guided_question,
      'connected', (select count(*) from public.quiz_participant_tokens t
        where t.session_id = s.id and t.last_seen_at > now() - interval '25 seconds'),
      'answered', (select coalesce(sum(a.answer_count), 0) from public.quiz_answer_totals a
        where a.session_id = s.id and a.question_number = s.guided_question)
    ),
    'answerTotals', (select coalesce(jsonb_agg(jsonb_build_object('questionNumber', a.question_number,
        'letters', a.answer_letters, 'count', a.answer_count)), '[]') from public.quiz_answer_totals a
        where a.session_id = s.id and a.question_number = s.guided_question and s.guided_phase = 'revealed'),
    'results', (select coalesce(jsonb_agg(jsonb_build_object('serviceId', t.service_id, 'count', t.result_count)), '[]')
        from public.quiz_service_totals t where t.session_id = s.id and s.guided_phase = 'finished'),
    'total', (select coalesce(sum(t.result_count), 0) from public.quiz_service_totals t where t.session_id = s.id)
  ) from public.quiz_sessions s where s.id = p_session_id and s.guided_phase is not null;
$$;

create or replace function public.cleanup_quiz_data()
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.quiz_sessions set status = 'closed', closed_at = expires_at
  where status = 'active' and expires_at <= now();
  delete from public.quiz_participant_tokens t using public.quiz_sessions s
  where t.session_id = s.id and s.status = 'closed'
    and (s.guided_phase is distinct from 'finished' or t.expires_at <= now());
  delete from public.quiz_sessions where status = 'closed' and closed_at <= now() - interval '30 days';
  delete from public.quiz_rate_limits where window_start < now() - interval '2 days';
end;
$$;

revoke all on function public.record_quiz_result(uuid, text, text), public.record_quiz_answers(uuid, text, jsonb, text),
  public.rank_guided_quiz(integer[], text), public.get_guided_quiz_state(uuid, text), public.record_guided_quiz_vote(uuid, text, integer, text),
  public.advance_guided_quiz(uuid, text, integer), public.get_guided_quiz_admin(uuid) from public, anon, authenticated;
grant execute on function public.record_quiz_result(uuid, text, text), public.record_quiz_answers(uuid, text, jsonb, text),
  public.get_guided_quiz_state(uuid, text), public.record_guided_quiz_vote(uuid, text, integer, text),
  public.advance_guided_quiz(uuid, text, integer), public.get_guided_quiz_admin(uuid) to service_role;
