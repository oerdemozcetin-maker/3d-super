with moved as (
  update public.room_boxes rb
     set x = v.new_x,
         z = -14.55,
         y = 0.08
    from (values
      ('water'::text, 4.55::numeric, -6.2::numeric, -4.5::numeric),
      ('bread'::text, 4.55::numeric, -6.9::numeric, -2.7::numeric),
      ('chips'::text, 4.55::numeric, -7.6::numeric, -0.9::numeric),
      ('milk'::text, 4.55::numeric, -8.3::numeric, 0.9::numeric),
      ('cola'::text, 6.45::numeric, -6.9::numeric, 2.7::numeric),
      ('cheese'::text, 6.45::numeric, -7.6::numeric, 4.5::numeric)
    ) as v(product_id, old_x, old_z, new_x)
   where rb.product_id = v.product_id
     and rb.x = v.old_x
     and rb.z = v.old_z
     and rb.y = 0
     and rb.holder is null
     and rb.gone = false
  returning rb.id
)
select count(*) as existing_boxes_moved_to_racks from moved;