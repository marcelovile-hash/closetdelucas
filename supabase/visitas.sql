-- Closet de Lucas: contador de visitas anónimo.
-- Pegar completo en Supabase > SQL Editor > New query > Run. Se puede ejecutar más de una vez sin perder datos.
-- Solo crea cosas nuevas: no toca productos, pedidos, ventas ni permisos existentes.

begin;

create table if not exists public.visit_events (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  dia        date not null default ((now() at time zone 'America/La_Paz')::date),
  visitante  text not null,               -- código al azar del navegador, sin datos personales
  tipo       text not null check (tipo in ('visita', 'prenda', 'carrito', 'contacto')),
  product_id bigint not null default 0,   -- 0 = no se refiere a una prenda
  origen     text not null default 'directo',
  equipo     text not null default 'otro',
  -- Cada persona cuenta una vez por día en cada cosa: recargar la página no infla los números.
  unique (dia, visitante, tipo, product_id)
);
create index if not exists visit_events_visitante on public.visit_events (visitante);

-- Nadie lee ni escribe la tabla directamente: solo a través de las tres funciones de abajo.
alter table public.visit_events enable row level security;
revoke all on public.visit_events from public, anon, authenticated;

create or replace function public.registrar_visita(
  p_visitante text, p_tipo text, p_product_id bigint default 0,
  p_origen text default 'directo', p_equipo text default 'otro'
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_hoy date := (now() at time zone 'America/La_Paz')::date;
  v_prod bigint := case when p_tipo = 'prenda' then coalesce(p_product_id, 0) else 0 end;
begin
  if p_visitante is null or p_visitante !~ '^[0-9a-f]{32}$' then return; end if;
  if p_tipo is null or p_tipo not in ('visita', 'prenda', 'carrito', 'contacto') then return; end if;
  if p_tipo = 'prenda' and not exists (select 1 from public.products p where p.id = v_prod) then return; end if;
  -- Topes contra abuso: por navegador y por día en total.
  if (select count(*) from public.visit_events e where e.dia = v_hoy and e.visitante = p_visitante) >= 300 then return; end if;
  if (select count(*) from public.visit_events e where e.dia = v_hoy) >= 20000 then return; end if;

  insert into public.visit_events (dia, visitante, tipo, product_id, origen, equipo)
  values (
    v_hoy, p_visitante, p_tipo, v_prod,
    case when p_origen in ('instagram','facebook','tiktok','whatsapp','google','otro') then p_origen else 'directo' end,
    case when p_equipo in ('iphone','android','computadora') then p_equipo else 'otro' end
  ) on conflict do nothing;

  -- Limpieza ocasional: no se guarda nada de más de 6 meses.
  if random() < 0.01 then
    delete from public.visit_events e where e.dia < v_hoy - 180;
  end if;
end $$;

-- Borra lo registrado por un navegador (celulares de la tienda). Hace falta conocer su código secreto.
create or replace function public.borrar_mis_visitas(p_visitante text) returns void
language sql security definer set search_path = '' as $$
  delete from public.visit_events e where e.visitante = p_visitante;
$$;

-- Resumen para el Panel: solo con la sesión de la dueña.
create or replace function public.resumen_visitas(p_dias int default 7) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_hoy date := (now() at time zone 'America/La_Paz')::date;
  v_dias int := least(greatest(coalesce(p_dias, 7), 1), 90);
  v_desde date := v_hoy - (v_dias - 1);
  r jsonb;
begin
  -- La dueña es la primera cuenta creada en el proyecto; cualquier otra cuenta queda fuera.
  if auth.uid() is distinct from (select u.id from auth.users u order by u.created_at limit 1) or auth.uid() is null then
    raise exception 'no_autorizado';
  end if;
  with e as (
    select * from public.visit_events where dia between v_desde and v_hoy
  ), primera as (   -- origen y equipo con que llegó cada persona por primera vez en el período
    select distinct on (visitante) visitante, origen, equipo from e order by visitante, id
  )
  select jsonb_build_object(
    'dias', v_dias,
    'desde_registro', (select min(dia) from public.visit_events),
    'hoy', (select count(distinct visitante) from e where dia = v_hoy),
    'visitantes', (select count(distinct visitante) from e),
    'vieron', (select count(distinct visitante) from e where tipo = 'prenda'),
    'carrito', (select count(distinct visitante) from e where tipo = 'carrito'),
    'contacto', (select count(distinct visitante) from e where tipo = 'contacto'),
    'volvieron', (select count(*) from (select 1 from e group by visitante having count(distinct dia) > 1) x),
    'por_dia', (select jsonb_agg(jsonb_build_object('dia', d::date,
        'n', (select count(distinct visitante) from e where e.dia = d::date)) order by d)
      from generate_series(v_desde::timestamp, v_hoy::timestamp, interval '1 day') d),
    'prendas', (select coalesce(jsonb_agg(jsonb_build_object('id', product_id, 'n', n) order by n desc, product_id desc), '[]'::jsonb)
      from (select product_id, count(distinct visitante) n from e where tipo = 'prenda'
            group by product_id order by n desc, product_id desc limit 10) t),
    'origenes', (select coalesce(jsonb_agg(jsonb_build_object('k', origen, 'n', n) order by n desc, origen), '[]'::jsonb)
      from (select origen, count(*) n from primera group by origen) t),
    'equipos', (select coalesce(jsonb_agg(jsonb_build_object('k', equipo, 'n', n) order by n desc, equipo), '[]'::jsonb)
      from (select equipo, count(*) n from primera group by equipo) t)
  ) into r;
  return r;
end $$;

revoke all on function public.registrar_visita(text, text, bigint, text, text) from public, anon, authenticated;
revoke all on function public.borrar_mis_visitas(text) from public, anon, authenticated;
revoke all on function public.resumen_visitas(int) from public, anon, authenticated;
grant execute on function public.registrar_visita(text, text, bigint, text, text) to anon, authenticated;
grant execute on function public.borrar_mis_visitas(text) to anon, authenticated;
grant execute on function public.resumen_visitas(int) to authenticated;

commit;

-- Avisa a la API que hay funciones nuevas.
notify pgrst, 'reload schema';
