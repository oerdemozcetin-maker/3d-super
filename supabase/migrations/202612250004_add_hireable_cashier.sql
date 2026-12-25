alter table public.rooms
  add column if not exists cashier_hired boolean not null default false;

create or replace function public.purchase_cashier(p_room_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_username text;
  v_room public.rooms%rowtype;
  v_cost numeric := 25000;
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
  if v_room.cashier_hired then raise exception 'Bu markette zaten bir kasiyer çalışıyor.'; end if;
  if v_room.cash_balance < v_cost then raise exception 'Kasiyer için 25.000 TL gerekli.'; end if;
  update public.rooms set cashier_hired = true,
    cash_balance = cash_balance - v_cost,
    daily_expenses = daily_expenses + v_cost
   where code = v_room.code returning * into v_room;
  return jsonb_build_object('cashier_hired', v_room.cashier_hired,
    'cash_balance', v_room.cash_balance, 'daily_expenses', v_room.daily_expenses, 'cost', v_cost);
end;
$function$;

revoke all on function public.purchase_cashier(text) from public;
grant execute on function public.purchase_cashier(text) to authenticated;
