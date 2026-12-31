begin;
do $$
declare
  host uuid := gen_random_uuid();
  first_result jsonb;
  replay jsonb;
  proof text := gen_random_uuid()::text;
begin
  first_result := room_create_once('ABC222','ludo','{"playerCount":2}',2,host,'QA',proof,'unused');
  replay := room_create_once('DEF333','ludo','{"playerCount":2}',2,host,'QA',proof,'unused');
  assert first_result is not null and first_result = replay;
  assert (select count(*) from room_players where token_hash = proof) = 1;
  assert (select count(*) from rooms where create_hash = proof) = 1;
  assert room_create_once('ABC223','hex','{}',2,host,'QA',proof,'unused') is null;
  delete from room_players where token_hash = proof;
  assert room_create_once('ABC224','ludo','{}',2,host,'QA',proof,'unused') is null;
  assert not has_function_privilege('anon','public.room_create_once(text,text,jsonb,integer,uuid,text,text,text)','execute');
end;
$$;
rollback;
