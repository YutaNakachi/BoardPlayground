-- 016 適用済みのローカル DB 用。テスト用の部屋は最後にロールバックする。
begin;
do $$
declare
  rid uuid;
  round_key uuid;
  host uuid := gen_random_uuid();
  guest uuid := gen_random_uuid();
  two jsonb := '{"playerCount":2}';
  three jsonb := '{"playerCount":3}';
begin
  insert into rooms(code, game_slug, host_player_id, game_options, passphrase_hash)
    values ('TST016', 'nebula-link', host, two, 'unused') returning id, round_id into rid, round_key;
  insert into room_players(room_id, player_id, seat_index, display_name, token_hash)
    values (rid,host,0,'a','a'), (rid,guest,1,'b','b');
  assert not room_resize(rid, guest, round_key, two, three, 3);
  assert room_resize(rid, host, round_key, two, three, 3);
  assert not room_resize(rid, host, round_key, two, two, 2);
  insert into room_players(room_id, player_id, seat_index, display_name, token_hash)
    values (rid,gen_random_uuid(),2,'c','c');
  assert not room_resize(rid, host, round_key, three, two, 2);
  assert room_start_game_with_ready(rid,host,null,two,'{}',0,null) = 'not-startable';
  assert room_leave(rid,'c',round_key) = 'left';
  assert room_resize(rid, host, round_key, three, two, 2);
  begin
    insert into room_players(room_id, player_id, seat_index, display_name)
      values (rid,gen_random_uuid(),2,'d');
    raise exception 'accepted stale seat';
  exception when raise_exception then
    assert sqlerrm = 'room_changed';
  end;
  assert room_start_game_with_ready(rid,host,null,two,'{}',0,null) = 'started';
  select round_id into round_key from rooms where id = rid;
  assert not room_resize(rid, host, round_key, two, three, 3);
  assert room_commit_move(rid,1,'{"phase":"game-over"}',null,true) = 2;
  assert not room_resize(rid, host, round_key, two, three, 3);
  assert room_set_rematch_ready(rid, guest, round_key, true);
  assert room_start_game_with_ready(rid,host,round_key,two,'{}',0,null) = 'started';
  assert (select code = 'TST016' and max_players = 2 from rooms where id = rid);
  assert (select version = 3 from room_state where room_id = rid);
end $$;
rollback;
