alter table public.room_players add column if not exists last_seen_at timestamptz not null default now();

create or replace function public.room_roster(p_room_id uuid,p_token_hash text)
returns table(player_id uuid, seat_index integer, display_name text, token_hash text, presence text)
language plpgsql set search_path = public as $$
begin
  update room_players p set last_seen_at = now()
    where p.room_id = p_room_id and p.token_hash = p_token_hash
      and p.last_seen_at <= now() - interval '15 seconds';
  return query select p.player_id, p.seat_index, p.display_name, p.token_hash,
    case when p.last_seen_at <= now() - interval '3 minutes' then 'absent'
         when p.last_seen_at <= now() - interval '90 seconds' then 'away'
         else 'online' end
    from room_players p where p.room_id = p_room_id order by p.seat_index;
end;
$$;

-- ホスト交代は元ホストの席を保持。解放は明示操作のみ。
create or replace function public.room_manage_seat(
  p_room_id uuid, p_token_hash text, p_round_id uuid, p_action text, p_seat integer
) returns boolean language plpgsql set search_path = public as $$
declare
  r rooms%rowtype;
  actor uuid;
  target uuid;
begin
  select * into r from rooms where id = p_room_id for update;
  if not found or r.status <> 'waiting' or r.expires_at <= now()
    or r.round_id is distinct from p_round_id then return false; end if;
  select player_id into actor from room_players where room_id = r.id and token_hash = p_token_hash;
  if not found then return false; end if;
  select player_id into target from room_players
    where room_id = r.id and seat_index = p_seat and player_id <> actor
      and last_seen_at <= now() - interval '3 minutes' for update;
  if not found then return false; end if;
  if p_action = 'takeover' and target = r.host_player_id then
    update rooms set host_player_id = actor where id = r.id;
  elsif p_action = 'release' and actor = r.host_player_id then
    delete from room_players where room_id = r.id and player_id = target;
  else
    return false;
  end if;
  update room_players set last_seen_at = now() where room_id = r.id and player_id = actor;
  return true;
end;
$$;

-- 部屋と不在者をロックして復帰・着手・次局との競合を防ぐ。
create or replace function public.room_end_match(
  p_room_id uuid, p_round_id uuid, p_token_hash text, p_abandoned boolean,
  p_expected_version integer, p_state jsonb, p_secrets jsonb
) returns integer language plpgsql set search_path = public as $$
declare
  actor uuid;
begin
  perform 1 from rooms where id = p_room_id and status = 'playing'
    and round_id = p_round_id and expires_at > now() for update;
  if not found then return -1; end if;
  select player_id into actor from room_players where room_id = p_room_id and token_hash = p_token_hash;
  if not found then return -1; end if;
  if p_abandoned then
    perform 1 from room_players where room_id = p_room_id and player_id <> actor
      and last_seen_at <= now() - interval '3 minutes' for update;
    if not found then return -2; end if;
    perform 1 from room_state where room_id = p_room_id and updated_at <= now() - interval '3 minutes';
    if not found then return -2; end if;
  end if;
  return room_commit_move(p_room_id, p_expected_version, p_state, null, true, p_secrets,
    case when p_secrets is null then 'keep' else 'save' end);
end;
$$;

revoke all on function public.room_roster(uuid,text), public.room_manage_seat(uuid,text,uuid,text,integer),
  public.room_end_match(uuid,uuid,text,boolean,integer,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.room_roster(uuid,text), public.room_manage_seat(uuid,text,uuid,text,integer),
  public.room_end_match(uuid,uuid,text,boolean,integer,jsonb,jsonb) to service_role;
