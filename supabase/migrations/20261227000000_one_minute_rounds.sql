-- Rounds last 60 seconds instead of 90. Only the interval changed.
-- "create or replace" keeps the existing access rules, and running this twice is harmless.
create or replace function public.round_for_move(p_game_id uuid, p_token_hash text, p_round_id uuid)
returns public.game_rounds
language plpgsql set search_path = '' as $$
declare
  game public.games;
  round public.game_rounds;
begin
  game := public.lock_game(p_game_id, p_token_hash);
  round := public.current_round(game, p_round_id);
  if game.timed and round.deadline is null and round.stage <> 'done' then
    update public.game_rounds set deadline = now() + interval '60 seconds' where id = round.id
      returning * into round;
  end if;
  return public.apply_timeout(round, interval '2 seconds');
end;
$$;
