-- 参加・退出・開始と同じ部屋行をロックして定員とオプションを一緒に変更する。
create or replace function public.room_resize(
  p_room_id uuid, p_host uuid, p_round uuid, p_previous jsonb, p_options jsonb, p_size integer
) returns boolean language plpgsql set search_path = public as $$
declare
  r rooms%rowtype;
begin
  select * into r from rooms where id = p_room_id for update;
  if not found or r.status <> 'waiting' or r.expires_at <= now()
    or r.host_player_id is distinct from p_host or r.round_id is distinct from p_round
    or r.game_options is distinct from p_previous
    or r.game_slug not in ('ludo', 'nebula-link', 'number-read')
    or p_size is null or p_size < 2 or p_size > (case when r.game_slug = 'number-read' then 5 else 4 end)
    or p_options -> 'playerCount' is distinct from to_jsonb(p_size)
    or (r.game_slug = 'number-read' and (r.game_options @> '{"finalOnly":true}' or p_options @> '{"finalOnly":true}'))
    or coalesce((p_options ->> 'firstPlayer')::integer, 0) not between 0 and p_size - 1
    or exists (select 1 from room_players where room_id = r.id and seat_index >= p_size)
  then
    return false;
  end if;
  update rooms set max_players = p_size, game_options = p_options where id = r.id;
  return true;
end;
$$;
revoke all on function public.room_resize(uuid, uuid, uuid, jsonb, jsonb, integer) from public, anon, authenticated;
grant execute on function public.room_resize(uuid, uuid, uuid, jsonb, jsonb, integer) to service_role;

-- join が空席を読んだ後で定員が減った場合も、範囲外の席は作らない。
create or replace function public.check_room_seat() returns trigger
language plpgsql set search_path = public as $$
begin
  perform 1 from rooms where id = new.room_id and status = 'waiting'
    and expires_at > now() and new.seat_index between 0 and max_players - 1 for update;
  if not found then raise exception 'room_changed'; end if;
  return new;
end;
$$;
drop trigger if exists check_room_seat on public.room_players;
create trigger check_room_seat before insert on public.room_players
  for each row execute function public.check_room_seat();

-- 古い人数で初期盤面を作っている間に増員・入室が完了した場合、
-- room_start_game の UPDATE を不成立にし、既存の not-startable を返す。
create or replace function public.check_room_start_size() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status = 'playing' and new.game_slug in ('ludo', 'nebula-link', 'number-read')
    and new.game_options -> 'playerCount' is distinct from to_jsonb(new.max_players)
  then
    return null;
  end if;
  return new;
end;
$$;
drop trigger if exists check_room_start_size on public.rooms;
create trigger check_room_start_size before update of game_options on public.rooms
  for each row execute function public.check_room_start_size();
