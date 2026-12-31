-- 部屋と最初の席を同時に確保する。再送は同じトークンの席にだけ戻す。
alter table public.rooms add column if not exists create_hash text;
create unique index if not exists rooms_create_hash on public.rooms(create_hash);

create or replace function public.room_create_once(
  p_code text, p_game_slug text, p_options jsonb, p_size integer,
  p_host uuid, p_name text, p_token_hash text, p_placeholder text
) returns jsonb language plpgsql set search_path = public as $$
declare
  r rooms%rowtype;
  original_host uuid;
begin
  if p_token_hash is null then raise exception 'missing_token'; end if;
  insert into rooms(code, game_slug, game_options, max_players, host_player_id, create_hash, passphrase_hash)
    values(p_code, p_game_slug, p_options, p_size, p_host, p_token_hash, p_placeholder)
    on conflict (create_hash) do nothing returning * into r;
  if found then
    insert into room_players(room_id, player_id, seat_index, display_name, token_hash)
      values(r.id, p_host, 0, p_name, p_token_hash);
    original_host := p_host;
  else
    select * into r from rooms where create_hash = p_token_hash for update;
    if not found or r.game_slug <> p_game_slug or r.expires_at <= now() then return null; end if;
    select player_id into original_host from room_players
      where room_id = r.id and seat_index = 0 and token_hash = p_token_hash;
    if not found then return null; end if;
  end if;
  return jsonb_build_object('roomId', r.id, 'code', r.code, 'playerId', original_host);
end;
$$;
revoke all on function public.room_create_once(text,text,jsonb,integer,uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.room_create_once(text,text,jsonb,integer,uuid,text,text,text) to service_role;
