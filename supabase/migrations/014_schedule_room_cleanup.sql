-- 期限切れの部屋（と古いレート制限の記録）を毎時17分に掃除する。
-- cleanup_expired_rooms() は 010 で定義（期限切れから1時間を過ぎた部屋を削除。
-- room_players / room_state / room_secrets は外部キーの cascade で一緒に消える）。

create extension if not exists pg_cron with schema pg_catalog;

grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

-- 再適用しても二重登録にならないよう、同名のジョブがあれば外してから登録する
do $$
begin
  if exists (select 1 from cron.job where jobname = 'cleanup-expired-rooms') then
    perform cron.unschedule('cleanup-expired-rooms');
  end if;
end;
$$;

select cron.schedule(
  'cleanup-expired-rooms',
  '17 * * * *',
  $$select public.cleanup_expired_rooms()$$
);
