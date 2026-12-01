-- Waiting rooms and finished rounds can lose a player without invalidating the room code.
create or replace function public.room_leave(
  p_room_id uuid, p_token_hash text, p_round_id uuid
) returns text
language plpgsql
set search_path = public
as $$
declare
  r rooms%rowtype;
  leaving_player uuid;
  next_host uuid;
begin
  select * into r from rooms where id = p_room_id for update;
  if not found or r.expires_at <= now() then
    return 'gone';
  end if;
  select player_id into leaving_player from room_players
    where room_id = r.id and token_hash = p_token_hash;
  if not found then
    return 'not-member';
  end if;
  if r.round_id is distinct from p_round_id then
    return 'changed';
  end if;
  if r.status = 'playing' and not exists (
    select 1 from room_state s where s.room_id = r.id and s.state ->> 'phase' = 'game-over'
  ) then
    return 'playing';
  end if;

  delete from room_players where room_id = r.id and player_id = leaving_player;
  select player_id into next_host from room_players
    where room_id = r.id
    order by (player_id = r.host_player_id) desc, joined_at, seat_index
    limit 1;
  if not found then
    delete from rooms where id = r.id;
    return 'left';
  end if;

  delete from room_secrets where room_id = r.id;
  delete from room_state where room_id = r.id;
  update rooms
     set host_player_id = next_host,
         status = 'waiting',
         round_id = case when r.status = 'waiting' then r.round_id else gen_random_uuid() end,
         rematch_ready_seats = '{}'
   where id = r.id;
  return 'left';
end;
$$;

revoke all on function public.room_leave(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.room_leave(uuid, text, uuid) to service_role;
