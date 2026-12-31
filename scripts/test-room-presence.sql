-- 017 まで適用したローカルDBで実行する。
begin;
do $$
declare
  rid uuid;
  rid_round uuid;
  host uuid := gen_random_uuid();
  guest uuid := gen_random_uuid();
begin
  insert into rooms(code, game_slug, host_player_id, passphrase_hash)
    values ('TST017','hex',host,'unused') returning id,round_id into rid,rid_round;
  insert into room_players(room_id, player_id, seat_index, display_name, token_hash)
    values (rid,host,0,'a','a'),(rid,guest,1,'b','b');
  assert not room_manage_seat(rid,'a',rid_round,'release',1);
  update room_players set last_seen_at = now() - interval '90 seconds' where room_id = rid and seat_index = 0;
  assert (select presence = 'away' from room_roster(rid,null) where seat_index = 0);
  assert not room_manage_seat(rid,'b',rid_round,'takeover',0);
  update room_players set last_seen_at = now() - interval '3 minutes' where room_id = rid and seat_index = 0;
  assert (select presence = 'absent' from room_roster(rid,'b') where seat_index = 0);
  assert not room_manage_seat(rid,'b',rid_round,'release',0);
  assert not room_manage_seat(rid,'c',rid_round,'takeover',0);
  assert not room_manage_seat(rid,'b',gen_random_uuid(),'takeover',0);
  assert room_manage_seat(rid,'b',rid_round,'takeover',0);
  assert (select count(*) = 2 from room_roster(rid,null));
  assert (select presence = 'online' from room_roster(rid,'a') where seat_index = 0);
  assert not room_manage_seat(rid,'b',rid_round,'release',0);
  update room_players set last_seen_at = now() - interval '3 minutes' where room_id = rid and seat_index = 0;
  assert room_manage_seat(rid,'b',rid_round,'release',0);
  insert into room_players(room_id, player_id, seat_index, display_name, token_hash)
    values (rid,host,0,'new','new');
  assert room_start_game_with_ready(rid,guest,null,'{}','{}',0,null) = 'started';
  select round_id into rid_round from rooms where id = rid;
  update room_players set last_seen_at = now() - interval '3 minutes' where room_id = rid and seat_index = 0;
  assert not room_manage_seat(rid,'b',rid_round,'release',0);
  assert room_end_match(rid,rid_round,'b',true,1,'{}',null) = -2;
  update room_state set updated_at = now() - interval '3 minutes' where room_id = rid;
  assert room_end_match(rid,rid_round,'new',true,1,'{}',null) = -2;
  assert room_end_match(rid,gen_random_uuid(),'b',true,1,'{}',null) = -1;
  assert room_end_match(rid,rid_round,'b',true,1,'{"phase":"game-over"}',null) = 2;
  assert (select status = 'finished' from rooms where id = rid);
end $$;
rollback;
