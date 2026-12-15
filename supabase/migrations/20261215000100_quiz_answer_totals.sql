create table public.quiz_answer_totals (
  session_id uuid not null references public.quiz_sessions(id) on delete cascade,
  question_number smallint not null check (question_number between 1 and 21),
  answer_letters text not null check (answer_letters <> '' and answer_letters ~ '^A?B?C?D?E?F?G?$'),
  answer_count bigint not null check (answer_count > 0),
  primary key (session_id, question_number, answer_letters)
);

alter table public.quiz_answer_totals enable row level security;
revoke all on public.quiz_answer_totals from public, anon, authenticated;
grant all on public.quiz_answer_totals to service_role;

-- Le jeton garde la liste des questions déjà comptées, sans les réponses choisies.
alter table public.quiz_participant_tokens
  add column answered_questions smallint[] not null default '{}';

create or replace function public.consume_quiz_rate_limit(
  p_action text,
  p_fingerprint_hash text,
  p_max_hits integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window_start timestamptz;
  v_hits integer;
begin
  if p_action not in ('create', 'join', 'submit', 'admin', 'close', 'answer')
     or p_fingerprint_hash !~ '^[a-f0-9]{64}$'
     or p_max_hits < 1 or p_window_seconds < 1 then
    return false;
  end if;

  v_window_start := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into public.quiz_rate_limits (action, fingerprint_hash, window_start, hit_count)
  values (p_action, p_fingerprint_hash, v_window_start, 1)
  on conflict (action, fingerprint_hash, window_start)
  do update set hit_count = public.quiz_rate_limits.hit_count + 1
  returning hit_count into v_hits;
  return v_hits <= p_max_hits;
end;
$$;

create function public.record_quiz_answers(
  p_session_id uuid,
  p_token_hash text,
  p_answers jsonb,
  p_service_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Lettres des colonnes du document Word, regroupées comme dans js/questions.js.
  v_options constant text[] := array[
    'A B CG D E F', 'ACD BEF G', 'A BE C D F G', 'A B C D EF G', 'A B CD EF G',
    'A B C DF E G', 'A BE C D F G', 'A B C D E F G', 'AE B CG D F', 'A BEF CD G',
    'A B C D EF G', 'A B C D EF G', 'A B C D E F G', 'AB C D EF G', 'AB CE DG F',
    'A B C D EF G', 'A B C D E F G', 'A BE C D F G', 'A B C D E F G', 'AB C D E F',
    'AB CE D F G'
  ];
  v_session public.quiz_sessions%rowtype;
  v_token public.quiz_participant_tokens%rowtype;
  v_result jsonb;
begin
  if jsonb_typeof(p_answers) is distinct from 'object' or p_answers = '{}'::jsonb then
    return jsonb_build_object('accepted', false, 'reason', 'invalid_answers');
  end if;
  if exists (
    select from jsonb_each_text(p_answers) as answer
    where answer.key !~ '^([1-9]|1[0-9]|2[01])$'
  ) then
    return jsonb_build_object('accepted', false, 'reason', 'invalid_answers');
  end if;
  if exists (
    select from jsonb_each_text(p_answers) as answer
    where (answer.value = any(string_to_array(v_options[answer.key::int], ' '))) is not true
  ) or (p_service_id is not null and (select count(*) from jsonb_object_keys(p_answers)) <> 21) then
    return jsonb_build_object('accepted', false, 'reason', 'invalid_answers');
  end if;

  -- Même ordre de verrouillage que record_quiz_result et la fermeture de session.
  select * into v_session from public.quiz_sessions where id = p_session_id for update;
  if not found or v_session.status <> 'active' or v_session.expires_at <= now() then
    return jsonb_build_object('accepted', false, 'reason', 'session_closed');
  end if;

  select * into v_token from public.quiz_participant_tokens
  where session_id = p_session_id and token_hash = p_token_hash for update;
  if not found or v_token.used_at is not null or v_token.expires_at <= now() then
    return jsonb_build_object('accepted', false, 'reason', 'token_used_or_expired');
  end if;

  if p_service_id is not null then
    v_result := public.record_quiz_result(p_session_id, p_token_hash, p_service_id);
    if not (v_result->>'accepted')::boolean then
      return v_result;
    end if;
  end if;

  with counted as (
    insert into public.quiz_answer_totals (session_id, question_number, answer_letters, answer_count)
    select p_session_id, answer.key::smallint, answer.value, 1
    from jsonb_each_text(p_answers) as answer
    where not (answer.key::smallint = any(v_token.answered_questions))
    on conflict (session_id, question_number, answer_letters)
    do update set answer_count = public.quiz_answer_totals.answer_count + 1
    returning question_number
  )
  update public.quiz_participant_tokens
  set answered_questions = answered_questions || array(select question_number from counted)
  where session_id = p_session_id and token_hash = p_token_hash and exists (select from counted);

  return jsonb_build_object('accepted', true);
end;
$$;

revoke all on function public.record_quiz_answers(uuid, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.record_quiz_answers(uuid, text, jsonb, text) to service_role;
