alter table public.rooms
  add column if not exists game_minutes integer not null default 480,
  add column if not exists game_day integer not null default 1;

create or replace function public.purchase_cashier(p_room_code text)
returns jsonb language plpgsql security definer set search_path = public
as $function$
declare
  v_username text;
  v_room public.rooms%rowtype;
  v_cost numeric := 3500;
begin
  if auth.uid() is null then raise exception 'Önce giriş yapmalısın.'; end if;
  select username into v_username from public.profiles
   where id = auth.uid() and coalesce(is_banned, false) = false;
  if v_username is null then raise exception 'Hesap bulunamadı veya askıya alınmış.'; end if;
  select * into v_room from public.rooms
   where code = upper(trim(coalesce(p_room_code, ''))) for update;
  if not found then raise exception 'Oda bulunamadı.'; end if;
  if not exists (select 1 from public.room_players where room_code = v_room.code and player_name = v_username) then
    raise exception 'Bu markette oyuncu değilsin.';
  end if;
  if v_room.cashier_hired then raise exception 'Kasiyer bugün için zaten kiralanmış.'; end if;
  if v_room.game_minutes >= 1320 then raise exception 'Dükkan kapalıyken kasiyer kiralanamaz.'; end if;
  if v_room.cash_balance < v_cost then raise exception 'Günlük kasiyer kirası için 3.500 TL gerekli.'; end if;
  update public.rooms set cashier_hired = true,
    cash_balance = cash_balance - v_cost,
    daily_expenses = daily_expenses + v_cost
   where code = v_room.code returning * into v_room;
  return jsonb_build_object('cashier_hired', v_room.cashier_hired,
    'cash_balance', v_room.cash_balance, 'daily_expenses', v_room.daily_expenses, 'cost', v_cost);
end;
$function$;

create or replace function public.advance_market_clock(p_room_code text, p_client_id text)
returns jsonb language plpgsql security definer set search_path = public
as $function$
declare v_room public.rooms%rowtype;
begin
  select * into v_room from public.rooms
   where code = upper(trim(coalesce(p_room_code, ''))) for update;
  if not found then raise exception 'Market odası bulunamadı.'; end if;
  if not exists (select 1 from public.room_players
    where room_code = v_room.code and client_id = p_client_id and is_host) then
    raise exception 'Oyun saatini yalnızca oda kurucusu ilerletebilir.';
  end if;
  if v_room.game_minutes < 1320 then
    update public.rooms set game_minutes = least(1320, game_minutes + 5)
     where code = v_room.code returning * into v_room;
  end if;
  return jsonb_build_object('game_minutes', v_room.game_minutes, 'game_day', v_room.game_day);
end;
$function$;

create or replace function public.end_day(p_room_code text, p_client_id text)
returns json language plpgsql security definer set search_path = public, extensions
as $function$
declare v_code text := upper(trim(coalesce(p_room_code, ''))); v_minutes integer;
begin
  if not exists (select 1 from public.room_players
    where room_code = v_code and client_id = p_client_id and is_host) then
    raise exception 'Günü yalnızca kurucu bitirebilir.';
  end if;
  select game_minutes into v_minutes from public.rooms where code = v_code for update;
  if not found then raise exception 'Market odası bulunamadı.'; end if;
  if coalesce(v_minutes, 480) < 1320 then
    raise exception 'Gün sonu için oyun saatinin 22:00 olması gerekiyor.';
  end if;
  update public.rooms set
    daily_revenue = 0, daily_expenses = 0,
    cash_sales = 0, card_sales = 0, cash_diff = 0,
    sales_count = 0, wrong_change = 0,
    cashier_hired = false,
    game_minutes = 480,
    game_day = game_day + 1
  where code = v_code;
  return json_build_object('ok', true, 'game_minutes', 480);
end;
$function$;

revoke all on function public.purchase_cashier(text) from public;
grant execute on function public.purchase_cashier(text) to authenticated;
revoke all on function public.advance_market_clock(text,text) from public;
grant execute on function public.advance_market_clock(text,text) to authenticated;
revoke all on function public.end_day(text,text) from public;
grant execute on function public.end_day(text,text) to authenticated;
