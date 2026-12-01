-- Accepter les nouveaux résultats tout en laissant les anciennes sessions utilisables.
create or replace function public.record_quiz_result(
  p_session_id uuid,
  p_token_hash text,
  p_service_id text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.quiz_sessions%rowtype;
  v_token_hash text;
begin
  if p_service_id not in (
    'accueil-etat-civil', 'secretariat-general', 'police-municipale', 'services-techniques',
    'astreinte-technique', 'environnement', 'mouillages-affaires-maritimes', 'urbanisme-vie-economique',
    'ccas', 'maison-habitants', 'residence-penhoet', 'finances-comptabilite', 'marches-juridiques',
    'drh', 'petite-enfance-jeunesse', 'sport-culture-associatif', 'communication', 'reserve-naturelle',
    'animation-education', 'social', 'conseil-population', 'administration', 'pas-fait-pour-la-mairie'
  ) then
    return jsonb_build_object('accepted', false, 'reason', 'invalid_service');
  end if;

  select * into v_session
  from public.quiz_sessions
  where id = p_session_id
  for update;

  if not found or v_session.status <> 'active' or v_session.expires_at <= now() then
    return jsonb_build_object('accepted', false, 'reason', 'session_closed');
  end if;

  update public.quiz_participant_tokens
  set used_at = now()
  where session_id = p_session_id
    and token_hash = p_token_hash
    and used_at is null
    and expires_at > now()
  returning token_hash into v_token_hash;

  if not found then
    return jsonb_build_object('accepted', false, 'reason', 'token_used_or_expired');
  end if;

  insert into public.quiz_service_totals (session_id, service_id, result_count)
  values (p_session_id, p_service_id, 1)
  on conflict (session_id, service_id)
  do update set result_count = public.quiz_service_totals.result_count + 1;

  return jsonb_build_object('accepted', true);
end;
$$;
