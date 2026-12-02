create table if not exists public.game_rule_play_clicks_daily (
  game_slug text not null,
  click_date date not null,
  click_count bigint not null check (click_count > 0),
  primary key (game_slug, click_date)
);

alter table public.game_rule_play_clicks_daily enable row level security;
revoke all on table public.game_rule_play_clicks_daily from public, anon, authenticated;
grant select, insert, update on table public.game_rule_play_clicks_daily to service_role;

create or replace function public.increment_game_rule_play_click(
  p_game_slug text,
  p_click_date date
)
returns void
language sql
set search_path = ''
as $$
  insert into public.game_rule_play_clicks_daily as clicks (game_slug, click_date, click_count)
  values (p_game_slug, p_click_date, 1)
  on conflict (game_slug, click_date)
  do update set click_count = clicks.click_count + 1;
$$;

revoke execute on function public.increment_game_rule_play_click(text, date) from public, anon, authenticated;
grant execute on function public.increment_game_rule_play_click(text, date) to service_role;
