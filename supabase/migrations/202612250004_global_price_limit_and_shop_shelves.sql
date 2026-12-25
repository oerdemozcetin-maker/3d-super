ALTER TABLE public.rooms
  ADD COLUMN IF NOT EXISTS shelf_units integer NOT NULL DEFAULT 1;

ALTER TABLE public.rooms
  DROP CONSTRAINT IF EXISTS rooms_shelf_units_check;
ALTER TABLE public.rooms
  ADD CONSTRAINT rooms_shelf_units_check CHECK (shelf_units BETWEEN 1 AND 4);

-- Existing stores keep their former shelf availability; only newly created stores start with one.
UPDATE public.rooms
   SET shelf_units = CASE WHEN market_level >= 3 THEN 4 ELSE 3 END
 WHERE shelf_units = 1;

CREATE OR REPLACE FUNCTION public.admin_update_settings(
  p_announcement text,
  p_maintenance_mode boolean,
  p_allow_registration boolean,
  p_default_starting_cash numeric,
  p_default_max_multiplier numeric
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_mult numeric := greatest(1.0, least(3.0, coalesce(p_default_max_multiplier, 1.5)));
BEGIN
  IF NOT public.is_game_admin() THEN RAISE EXCEPTION 'Yetkisiz işlem.'; END IF;

  UPDATE public.game_settings
     SET announcement = left(trim(coalesce(p_announcement, '')), 260),
         maintenance_mode = coalesce(p_maintenance_mode, false),
         allow_registration = coalesce(p_allow_registration, true),
         default_starting_cash = greatest(1000, least(10000000, coalesce(p_default_starting_cash, 25000))),
         default_max_multiplier = v_mult,
         updated_at = now()
   WHERE id = 1;

  UPDATE public.rooms
     SET max_price_multiplier = v_mult;

  UPDATE public.room_products rp
     SET sale_price = greatest(
       ceil(pc.purchase_price * 0.90 * 2) / 2,
       least(rp.sale_price, floor(pc.purchase_price * v_mult * 2) / 2)
     )
    FROM public.product_catalog pc
   WHERE pc.product_id = rp.product_id;

  PERFORM public._log_admin_action('ayar_guncelle', 'game_settings', jsonb_build_object(
    'maintenance', p_maintenance_mode,
    'allow_reg', p_allow_registration,
    'cash', p_default_starting_cash,
    'mult', v_mult
  ));
  RETURN json_build_object('ok', true, 'default_max_multiplier', v_mult);
END;
$function$;

CREATE OR REPLACE FUNCTION public.purchase_shelf_unit(p_room_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_username text;
  v_room public.rooms%rowtype;
  v_next integer;
  v_cost numeric;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Önce giriş yapmalısın.'; END IF;

  SELECT username INTO v_username
    FROM public.profiles
   WHERE id = auth.uid() AND coalesce(is_banned, false) = false;
  IF v_username IS NULL THEN RAISE EXCEPTION 'Hesap bulunamadı veya askıya alınmış.'; END IF;

  SELECT * INTO v_room
    FROM public.rooms
   WHERE code = upper(trim(coalesce(p_room_code, '')))
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Oda bulunamadı.'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.room_players
     WHERE room_code = v_room.code AND player_name = v_username
  ) THEN RAISE EXCEPTION 'Bu markette oyuncu değilsin.'; END IF;

  v_next := coalesce(v_room.shelf_units, 1) + 1;
  IF v_next > 4 THEN RAISE EXCEPTION 'Tüm raf üniteleri zaten satın alınmış.'; END IF;
  IF v_next = 4 AND v_room.market_level < 2 THEN
    RAISE EXCEPTION 'Dördüncü raf için önce marketi 2. seviyeye yükseltmelisin.';
  END IF;

  v_cost := CASE v_next WHEN 2 THEN 15000 WHEN 3 THEN 30000 WHEN 4 THEN 50000 ELSE 999999999 END;
  IF v_room.cash_balance < v_cost THEN
    RAISE EXCEPTION 'Yetersiz bakiye. Gerekli: % TL.', to_char(v_cost, 'FM999G999G990');
  END IF;

  UPDATE public.rooms
     SET shelf_units = v_next,
         cash_balance = cash_balance - v_cost,
         daily_expenses = daily_expenses + v_cost
   WHERE code = v_room.code
   RETURNING * INTO v_room;

  RETURN jsonb_build_object(
    'shelf_units', v_room.shelf_units,
    'cash_balance', v_room.cash_balance,
    'daily_expenses', v_room.daily_expenses,
    'cost', v_cost
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.purchase_shelf_unit(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.purchase_shelf_unit(text) TO authenticated;
