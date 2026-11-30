-- 再戦でも room_state.version を 1 に戻さず、前の対局から増やし続ける。
--
-- これまでは再戦のたびに version = 1 に戻していたため、前の対局の遅れて届いた更新
-- （Realtime・ポーリング・着手 API の応答）と新しい対局の更新が同じ番号帯でぶつかり、
-- クライアントが「打った手が一瞬戻る／戻ってまた進む」表示になることがあった。
-- version を部屋全体で単調増加にすれば、クライアントは「今より大きい version だけ適用」
-- という単純な規則で古い更新を確実に捨てられる。
--
-- room_secrets の version は room_state と常に一致させる（secret-move の前提）。

create or replace function public.room_start_game(
  p_room_id uuid,
  p_game_options jsonb,
  p_state jsonb,
  p_current_player integer,
  p_secrets jsonb default null
) returns boolean
language plpgsql
set search_path = public
as $$
declare
  v_new integer;
begin
  update rooms r
     set status = 'playing',
         game_options = coalesce(p_game_options, r.game_options),
         expires_at = greatest(r.expires_at, now() + interval '24 hours')
   where r.id = p_room_id
     and r.expires_at > now()
     and (
       r.status in ('waiting', 'finished')
       or (
         r.status = 'playing'
         and exists (
           select 1
             from room_state s
            where s.room_id = r.id
              and s.state ->> 'phase' = 'game-over'
         )
       )
     );

  if not found then
    return false;
  end if;

  insert into room_state (room_id, state, version, current_player, updated_at)
  values (p_room_id, p_state, 1, p_current_player, now())
  on conflict (room_id) do update
    set state = excluded.state,
        version = room_state.version + 1,
        current_player = excluded.current_player,
        updated_at = excluded.updated_at
  returning version into v_new;

  if p_secrets is null then
    delete from room_secrets where room_id = p_room_id;
  else
    insert into room_secrets (room_id, payload, version, updated_at)
    values (p_room_id, p_secrets, v_new, now())
    on conflict (room_id) do update
      set payload = excluded.payload,
          version = v_new,
          updated_at = excluded.updated_at;
  end if;

  return true;
end;
$$;

revoke all on function public.room_start_game(uuid, jsonb, jsonb, integer, jsonb) from public, anon, authenticated;
grant execute on function public.room_start_game(uuid, jsonb, jsonb, integer, jsonb) to service_role;
