-- Market progression: additive schema change.
alter table public.rooms
  add column if not exists market_level integer not null default 1,
  add column if not exists market_xp bigint not null default 0,
  add column if not exists xp_revenue_claimed numeric not null default 0;

alter table public.rooms
  drop constraint if exists rooms_market_level_check;
alter table public.rooms
  add constraint rooms_market_level_check check (market_level between 1 and 8);
alter table public.rooms
  drop constraint if exists rooms_market_xp_check;
alter table public.rooms
  add constraint rooms_market_xp_check check (market_xp >= 0);
alter table public.rooms
  drop constraint if exists rooms_xp_revenue_claimed_check;
alter table public.rooms
  add constraint rooms_xp_revenue_claimed_check check (xp_revenue_claimed >= 0);

create or replace function public.claim_market_xp(p_room_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_username text;
  v_room public.rooms%rowtype;
  v_delta numeric;
  v_gain bigint;
begin
  if auth.uid() is null then raise exception 'Önce giriş yapmalısın.'; end if;
  select username into v_username
    from public.profiles
   where id = auth.uid() and coalesce(is_banned, false) = false;
  if v_username is null then raise exception 'Hesap bulunamadı veya askıya alınmış.'; end if;

  select * into v_room
    from public.rooms
   where code = upper(trim(coalesce(p_room_code, '')))
   for update;
  if not found then raise exception 'Oda bulunamadı.'; end if;
  if not exists (
    select 1 from public.room_players
     where room_code = v_room.code and player_name = v_username
  ) then raise exception 'Bu markette oyuncu değilsin.'; end if;

  if coalesce(v_room.daily_revenue, 0) < coalesce(v_room.xp_revenue_claimed, 0) then
    v_delta := greatest(0, coalesce(v_room.daily_revenue, 0));
  else
    v_delta := greatest(0, coalesce(v_room.daily_revenue, 0) - coalesce(v_room.xp_revenue_claimed, 0));
  end if;
  v_gain := floor(v_delta / 100)::bigint;

  update public.rooms
     set market_xp = market_xp + v_gain,
         xp_revenue_claimed = greatest(0, coalesce(daily_revenue, 0))
   where code = v_room.code;

  return jsonb_build_object(
    'market_level', v_room.market_level,
    'market_xp', v_room.market_xp + v_gain,
    'xp_gained', v_gain
  );
end;
$$;

create or replace function public.purchase_market_upgrade(p_room_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_username text;
  v_room public.rooms%rowtype;
  v_next integer;
  v_cost numeric;
  v_need bigint;
begin
  if auth.uid() is null then raise exception 'Önce giriş yapmalısın.'; end if;
  select username into v_username
    from public.profiles
   where id = auth.uid() and coalesce(is_banned, false) = false;
  if v_username is null then raise exception 'Hesap bulunamadı veya askıya alınmış.'; end if;

  select * into v_room
    from public.rooms
   where code = upper(trim(coalesce(p_room_code, '')))
   for update;
  if not found then raise exception 'Oda bulunamadı.'; end if;
  if not exists (
    select 1 from public.room_players
     where room_code = v_room.code and player_name = v_username
  ) then raise exception 'Bu markette oyuncu değilsin.'; end if;

  v_next := v_room.market_level + 1;
  if v_next > 8 then raise exception 'Market en yüksek seviyede.'; end if;

  v_cost := case v_next
    when 2 then 30000
    when 3 then 65000
    when 4 then 120000
    when 5 then 220000
    when 6 then 400000
    when 7 then 750000
    when 8 then 1300000
    else 999999999
  end;
  v_need := case v_next
    when 2 then 0
    when 3 then 300
    when 4 then 800
    when 5 then 1500
    when 6 then 2500
    when 7 then 4000
    when 8 then 6000
    else 999999999
  end;

  if v_room.cash_balance < v_cost then
    raise exception 'Yetersiz bakiye. Gerekli: % TL.', to_char(v_cost, 'FM999G999G990');
  end if;
  if v_room.market_xp < v_need then
    raise exception 'Yetersiz deneyim. Gerekli: % XP.', v_need;
  end if;

  update public.rooms
     set cash_balance = cash_balance - v_cost,
         market_level = v_next
   where code = v_room.code;

  return jsonb_build_object(
    'market_level', v_next,
    'market_xp', v_room.market_xp,
    'cash_balance', v_room.cash_balance - v_cost,
    'cost', v_cost
  );
end;
$$;

revoke all on function public.claim_market_xp(text) from public, anon;
revoke all on function public.purchase_market_upgrade(text) from public, anon;
grant execute on function public.claim_market_xp(text) to authenticated;
grant execute on function public.purchase_market_upgrade(text) to authenticated;
