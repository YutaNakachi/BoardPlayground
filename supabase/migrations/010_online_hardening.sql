-- オンライン対戦の堅牢化
--
-- 1. room_players.token_hash: プレイヤーごとの秘密トークン（SHA-256）。
--    API は x-player-token ヘッダーのトークンから席を特定する（playerId だけでは認証しない）。
-- 2. rooms / room_players の anon SELECT を廃止（ブラウザは API 経由でのみ読む）。
--    room_state は Realtime postgres_changes のため anon SELECT を残す（秘密情報は room_secrets 側）。
-- 3. room_commit_move / room_start_game: room_state・room_secrets・rooms.status を 1 トランザクションで更新。
-- 4. api_rate_limit + api_rate_limit_hit: /api/rooms/* の IP 単位レート制限。
-- 5. cleanup_expired_rooms: 期限切れ部屋の削除（pg_cron 等で定期実行は任意）。
--
-- 適用順: このマイグレーションを先に適用してからアプリをデプロイする。

-- ---------------------------------------------------------------------------
-- 1. プレイヤートークン
-- ---------------------------------------------------------------------------
alter table public.room_players
  add column if not exists token_hash text;

create index if not exists room_players_room_token_idx
  on public.room_players (room_id, token_hash);

-- ---------------------------------------------------------------------------
-- 2. anon から rooms / room_players を読めなくする
-- ---------------------------------------------------------------------------
drop policy if exists "anon_select_rooms" on public.rooms;
drop policy if exists "anon_select_room_players" on public.room_players;

revoke select on public.rooms from anon, authenticated;
revoke select on public.room_players from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. 着手・開始の原子的な書き込み
-- ---------------------------------------------------------------------------

-- 着手を確定する。
-- 戻り値: 新しい version / null = version 競合 / -1 = 対局中でない・期限切れ
-- p_secrets_mode: 'keep'（触らない） | 'save'（p_secrets を新 version で保存） | 'delete'
create or replace function public.room_commit_move(
  p_room_id uuid,
  p_expected_version integer,
  p_state jsonb,
  p_current_player integer,
  p_finished boolean,
  p_secrets jsonb default null,
  p_secrets_mode text default 'keep'
) returns integer
language plpgsql
set search_path = public
as $$
declare
  v_new integer;
begin
  -- 部屋行をロックし、開始（再戦）と着手を直列化する
  perform 1
    from rooms
   where id = p_room_id
     and status = 'playing'
     and expires_at > now()
   for update;
  if not found then
    return -1;
  end if;

  update room_state
     set state = p_state,
         version = version + 1,
         current_player = p_current_player,
         updated_at = now()
   where room_id = p_room_id
     and version = p_expected_version
  returning version into v_new;

  if v_new is null then
    return null;
  end if;

  if p_secrets_mode = 'save' then
    insert into room_secrets (room_id, payload, version, updated_at)
    values (p_room_id, coalesce(p_secrets, '{}'::jsonb), v_new, now())
    on conflict (room_id) do update
      set payload = excluded.payload,
          version = excluded.version,
          updated_at = excluded.updated_at;
  elsif p_secrets_mode = 'delete' then
    delete from room_secrets where room_id = p_room_id;
  end if;

  update rooms
     set expires_at = greatest(expires_at, now() + interval '24 hours'),
         status = case when p_finished then 'finished' else status end
   where id = p_room_id;

  return v_new;
end;
$$;

-- 対局を開始する（初回・再戦）。待機中・終局後だけ playing へ遷移する（二重開始防止）。
-- status 更新に失敗して playing のまま終局した部屋も、終局状態なら再戦できる。
-- p_secrets が null なら room_secrets を消す。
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
        version = 1,
        current_player = excluded.current_player,
        updated_at = excluded.updated_at;

  if p_secrets is null then
    delete from room_secrets where room_id = p_room_id;
  else
    insert into room_secrets (room_id, payload, version, updated_at)
    values (p_room_id, p_secrets, 1, now())
    on conflict (room_id) do update
      set payload = excluded.payload,
          version = 1,
          updated_at = excluded.updated_at;
  end if;

  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. API レート制限（固定ウィンドウ）
-- ---------------------------------------------------------------------------
create table if not exists public.api_rate_limit (
  bucket text primary key,
  window_start timestamptz not null default now(),
  hits integer not null default 0
);

alter table public.api_rate_limit enable row level security;
revoke all on public.api_rate_limit from anon, authenticated;
grant select, insert, update, delete on public.api_rate_limit to service_role;

-- 1 回分を記録し、上限以内なら true
create or replace function public.api_rate_limit_hit(
  p_bucket text,
  p_window_seconds integer,
  p_max integer
) returns boolean
language plpgsql
set search_path = public
as $$
declare
  v_hits integer;
begin
  insert into api_rate_limit as r (bucket, window_start, hits)
  values (p_bucket, now(), 1)
  on conflict (bucket) do update
    set window_start = case
          when r.window_start <= now() - make_interval(secs => p_window_seconds) then now()
          else r.window_start
        end,
        hits = case
          when r.window_start <= now() - make_interval(secs => p_window_seconds) then 1
          else r.hits + 1
        end
  returning hits into v_hits;

  return v_hits <= p_max;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. 期限切れ部屋の掃除
-- ---------------------------------------------------------------------------
-- 期限から p_grace 経過した部屋を削除（room_players / room_state / room_secrets は cascade）。
-- 定期実行は任意。例（pg_cron 有効時）:
--   select cron.schedule('cleanup-expired-rooms', '17 * * * *', $$select public.cleanup_expired_rooms()$$);
create or replace function public.cleanup_expired_rooms(
  p_grace interval default interval '1 hour'
) returns integer
language plpgsql
set search_path = public
as $$
declare
  v_count integer;
begin
  delete from rooms where expires_at < now() - p_grace;
  get diagnostics v_count = row_count;

  delete from api_rate_limit where window_start < now() - interval '1 day';

  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- 関数の実行権限: service_role（Next.js API）のみ
-- ---------------------------------------------------------------------------
revoke all on function public.room_commit_move(uuid, integer, jsonb, integer, boolean, jsonb, text) from public, anon, authenticated;
revoke all on function public.room_start_game(uuid, jsonb, jsonb, integer, jsonb) from public, anon, authenticated;
revoke all on function public.api_rate_limit_hit(text, integer, integer) from public, anon, authenticated;
revoke all on function public.cleanup_expired_rooms(interval) from public, anon, authenticated;

grant execute on function public.room_commit_move(uuid, integer, jsonb, integer, boolean, jsonb, text) to service_role;
grant execute on function public.room_start_game(uuid, jsonb, jsonb, integer, jsonb) to service_role;
grant execute on function public.api_rate_limit_hit(text, integer, integer) to service_role;
grant execute on function public.cleanup_expired_rooms(interval) to service_role;
