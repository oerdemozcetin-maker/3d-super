create or replace function public.create_room(
  p_code text,
  p_password text,
  p_host_name text,
  p_client_id text,
  p_market_name text,
  p_max_multiplier numeric default 1.5
)
returns json
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_settings public.game_settings%rowtype;
  v_profile public.profiles%rowtype;
  v_mult numeric;
  v_start_cash numeric;
  v_name text := left(coalesce(nullif(trim(p_market_name), ''), 'SüperMarket'), 22);
  v_host text;
  v_pids text[] := array['water','bread','chips','milk','cola','cheese'];
  v_xs numeric[] := array[-4.5, -2.7, -0.9, 0.9, 2.7, 4.5];
  v_zs numeric[] := array[-14.55, -14.55, -14.55, -14.55, -14.55, -14.55];
  v_tids text[] := array['u1_0','u1_1','u1_2','u1_3','u2_0','u2_1'];
  i int;
  k int;
begin
  if auth.uid() is null then
    raise exception 'Oda oluşturmak için önce giriş yapmalısın.';
  end if;
  if not exists (select 1 from auth.users where id = auth.uid() and email_confirmed_at is not null) then
    raise exception 'Lütfen önce e-posta adresini onayla.';
  end if;

  select * into v_profile from public.profiles where id = auth.uid();
  if coalesce(v_profile.is_banned, false) then
    raise exception 'Hesabın askıya alınmış: %', coalesce(nullif(v_profile.ban_reason, ''), 'Yönetici kararı');
  end if;

  select * into v_settings from public.game_settings where id = 1;
  if coalesce(v_settings.maintenance_mode, false) and coalesce(v_profile.role, 'player') <> 'admin' then
    raise exception 'Oyun şu an bakım modunda. Lütfen daha sonra tekrar dene.';
  end if;

  v_host := left(coalesce(nullif(trim(v_profile.username), ''), nullif(trim(p_host_name), ''), 'Kurucu'), 20);
  v_mult := least(3.0, greatest(1.0, coalesce(v_settings.default_max_multiplier, p_max_multiplier, 1.5)));
  v_start_cash := least(10000000, greatest(1000, coalesce(v_settings.default_starting_cash, 25000)));

  if v_code !~ '^[A-Z0-9]{6}$' then raise exception 'Geçersiz oda kodu.'; end if;
  if coalesce(trim(p_client_id), '') = '' then raise exception 'Oyuncu kimliği eksik.'; end if;
  if exists (select 1 from rooms where code = v_code) then raise exception 'Bu oda kodu zaten kullanımda, tekrar dene.'; end if;

  insert into rooms (code, market_name, max_price_multiplier, cash_balance)
  values (v_code, v_name, v_mult, v_start_cash);

  insert into room_secrets (room_code, password_hash)
  values (v_code, case when coalesce(p_password, '') = '' then null else crypt(p_password, gen_salt('bf')) end);

  insert into room_products (room_code, product_id, sale_price, shelf_stock, crate_stock)
  select v_code, c.product_id,
    greatest(ceil(c.purchase_price * 0.9 * 2) / 2,
      least(floor(c.purchase_price * v_mult * 2) / 2, round(c.default_price * 2) / 2)),
    least(12, c.initial_shelf), 0
  from product_catalog c;

  for k in 1 .. array_length(v_pids, 1) loop
    insert into room_tiers (room_code, tier_id, product_id, qty)
    select v_code, v_tids[k], c.product_id, least(12, c.initial_shelf)
    from product_catalog c where c.product_id = v_pids[k];
  end loop;

  for i in 1 .. array_length(v_pids, 1) loop
    insert into room_boxes (room_code, product_id, qty, x, z, y)
    select v_code, v_pids[i], 6, v_xs[i], v_zs[i], 0.08
    where exists (select 1 from product_catalog where product_id = v_pids[i]);
  end loop;

  insert into room_players (room_code, client_id, player_name, is_host)
  values (v_code, p_client_id, v_host, true);

  return json_build_object('ok', true, 'code', v_code);
end;
$function$;
