-- A new round gets a new ID even when the game-state version returns to 1.
alter table public.rooms
  add column if not exists round_id uuid not null default gen_random_uuid(),
  add column if not exists rematch_ready_seats integer[] not null default '{}';

create or replace function public.room_set_rematch_ready(
  p_room_id uuid, p_player_id uuid, p_round_id uuid, p_ready boolean
) returns boolean
language plpgsql
set search_path = public
as $$
declare
  r rooms%rowtype;
  member_seat integer;
begin
  select * into r from rooms where id = p_room_id for update;
  if not found or r.expires_at <= now()
    or r.round_id is distinct from p_round_id
    or not exists (select 1 from room_state s where s.room_id = r.id and s.state ->> 'phase' = 'game-over')
  then
    return false;
  end if;

  select seat_index into member_seat from room_players
   where room_id = r.id and player_id = p_player_id;
  if not found or r.host_player_id = p_player_id then
    return false;
  end if;

  update rooms
     set rematch_ready_seats = case when p_ready and not (member_seat = any(r.rematch_ready_seats))
       then array_append(r.rematch_ready_seats, member_seat)
       when not p_ready then array_remove(r.rematch_ready_seats, member_seat)
       else r.rematch_ready_seats end
   where id = r.id;
  return true;
end;
$$;

-- Serialize checks, the existing atomic start and readiness reset on the room row.
create or replace function public.room_start_game_with_ready(
  p_room_id uuid, p_player_id uuid, p_round_id uuid,
  p_game_options jsonb, p_state jsonb, p_current_player integer, p_secrets jsonb
) returns text
language plpgsql
set search_path = public
as $$
declare
  r rooms%rowtype;
begin
  select * into r from rooms where id = p_room_id for update;
  if not found or r.expires_at <= now() or r.host_player_id is distinct from p_player_id then
    return 'not-startable';
  end if;
  if (select count(*) from room_players where room_id = r.id) <> coalesce(r.max_players, 2)
    or not exists (select 1 from room_players where room_id = r.id and player_id = p_player_id)
  then
    return 'not-startable';
  end if;

  if r.status <> 'waiting' then
    if r.round_id is distinct from p_round_id then
      return 'not-startable';
    end if;
    if exists (
      select 1 from room_players p
      where p.room_id = r.id and p.player_id <> r.host_player_id
        and not (p.seat_index = any(r.rematch_ready_seats))
    ) then
      return 'not-ready';
    end if;
  elsif p_round_id is not null then
    return 'not-startable';
  end if;

  if not room_start_game(r.id, p_game_options, p_state, p_current_player, p_secrets) then
    return 'not-startable';
  end if;
  update rooms set round_id = gen_random_uuid(), rematch_ready_seats = '{}' where id = r.id;
  return 'started';
end;
$$;

revoke all on function public.room_set_rematch_ready(uuid, uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.room_start_game_with_ready(uuid, uuid, uuid, jsonb, jsonb, integer, jsonb) from public, anon, authenticated;
grant execute on function public.room_set_rematch_ready(uuid, uuid, uuid, boolean) to service_role;
grant execute on function public.room_start_game_with_ready(uuid, uuid, uuid, jsonb, jsonb, integer, jsonb) to service_role;
