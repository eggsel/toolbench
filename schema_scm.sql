-- Supply chain modules. Run this ONCE in the Supabase SQL Editor AFTER schema.sql.

alter table public.profiles add column if not exists email text;
update public.profiles p set email = u.email from auth.users u where u.id = p.id;
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in
  ('customer','admin','supply_chain','procurement','planner','inventory','logistics','manager'));

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  insert into profiles(id, full_name, email) values (new.id, new.raw_user_meta_data->>'full_name', new.email);
  return new; end $$;

-- is_admin() now means "any staff role"; is_sysadmin() is the real administrator
create or replace function public.is_admin() returns boolean
language sql security definer set search_path = public stable as
$$ select exists(select 1 from profiles where id = auth.uid() and role <> 'customer') $$;
create function public.is_sysadmin() returns boolean
language sql security definer set search_path = public stable as
$$ select exists(select 1 from profiles where id = auth.uid() and role = 'admin') $$;
create policy "sysadmin edits profiles" on public.profiles for update using (is_sysadmin()) with check (is_sysadmin());

create table public.suppliers(
  id bigint generated always as identity primary key,
  name text not null, contact text, lead_time_days int not null default 7 check (lead_time_days >= 0));
create table public.components(
  id bigint generated always as identity primary key,
  supplier_id bigint references public.suppliers(id),
  name text not null, stock int not null default 0 check (stock >= 0),
  reorder_level int not null default 0, unit_cost numeric(10,2) not null default 0);
create table public.bom(
  id bigint generated always as identity primary key,
  product_id bigint not null references public.products(id) on delete cascade,
  component_id bigint not null references public.components(id) on delete cascade,
  qty_required int not null check (qty_required > 0), unique(product_id, component_id));
create table public.purchase_orders(
  id bigint generated always as identity primary key,
  supplier_id bigint references public.suppliers(id), user_id uuid references auth.users,
  order_date date default current_date, expected_date date,
  status text not null default 'draft' check (status in ('draft','sent','received','cancelled')));
create table public.po_items(
  id bigint generated always as identity primary key,
  po_id bigint not null references public.purchase_orders(id) on delete cascade,
  component_id bigint not null references public.components(id),
  qty int not null check (qty > 0), unit_cost numeric(10,2) not null default 0);
create table public.inventory_txn(
  id bigint generated always as identity primary key,
  user_id uuid references auth.users, item_type text not null check (item_type in ('component','product')),
  item_id bigint not null, txn_type text not null check (txn_type in ('receipt','issue','adjustment')),
  qty int not null, txn_date timestamptz default now());
create table public.carriers(
  id bigint generated always as identity primary key, name text not null, rate_per_km numeric(10,2) not null);
create table public.deliveries(
  id bigint generated always as identity primary key,
  order_id bigint not null unique references public.orders(id) on delete cascade,
  carrier_id bigint references public.carriers(id), route text, distance_km numeric(8,1) default 0,
  ship_date date, transit_days int default 1, cost numeric(10,2) default 0, delivered_on date,
  status text not null default 'scheduled' check (status in ('scheduled','in_transit','delivered','delayed')));
create table public.demand_forecast(
  id bigint generated always as identity primary key,
  product_id bigint not null references public.products(id) on delete cascade,
  period text not null, forecast_qty int not null, unique(product_id, period));
create table public.production_plan(
  id bigint generated always as identity primary key,
  product_id bigint not null references public.products(id),
  target_qty int not null check (target_qty > 0), capacity_qty int, carrying_cost numeric(10,2) default 0,
  start_date date not null, end_date date,
  status text not null default 'planned' check (status in ('planned','in_progress','done')));

-- staff-only access to every supply chain table
do $$ declare t text; begin
  foreach t in array array['suppliers','components','bom','purchase_orders','po_items','inventory_txn','carriers','deliveries','demand_forecast','production_plan'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "staff %1$s" on public.%1$I for all using (is_admin()) with check (is_admin())', t);
  end loop; end $$;

-- stock movement (receipt / issue / adjustment) with a log entry
create function public.stock_move(p_kind text, p_id bigint, p_type text, p_qty int) returns void
language plpgsql security definer set search_path = public as $$
declare d int := case p_type when 'issue' then -abs(p_qty) when 'receipt' then abs(p_qty) else p_qty end;
begin
  if not is_admin() then raise exception 'Not allowed'; end if;
  if p_kind = 'component' then update components set stock = stock + d where id = p_id;
  else update products set stock = stock + d where id = p_id; end if;
  insert into inventory_txn(user_id, item_type, item_id, txn_type, qty) values (auth.uid(), p_kind, p_id, p_type, d);
end $$;

-- receiving a purchase order adds its components to stock
create function public.receive_po(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare i record;
begin
  if not is_admin() then raise exception 'Not allowed'; end if;
  if not exists(select 1 from purchase_orders where id = p_id and status in ('draft','sent')) then
    raise exception 'This purchase order is already closed'; end if;
  for i in select * from po_items where po_id = p_id loop
    update components set stock = stock + i.qty where id = i.component_id;
    insert into inventory_txn(user_id, item_type, item_id, txn_type, qty) values (auth.uid(), 'component', i.component_id, 'receipt', i.qty);
  end loop;
  update purchase_orders set status = 'received' where id = p_id;
end $$;

-- demand forecast: 3-month moving average of non-cancelled orders, for next month
create function public.generate_forecast() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not is_admin() then raise exception 'Not allowed'; end if;
  insert into demand_forecast(product_id, period, forecast_qty)
  select p.id, to_char(date_trunc('month', now()) + interval '1 month', 'YYYY-MM'), coalesce(round(sum(s.qty) / 3.0), 0)
  from products p left join (
    select i.product_id, i.qty from order_items i join orders o on o.id = i.order_id
    where o.status <> 'cancelled' and o.created_at >= date_trunc('month', now()) - interval '3 months') s
    on s.product_id = p.id where p.active group by p.id
  on conflict (product_id, period) do update set forecast_qty = excluded.forecast_qty;
  get diagnostics n = row_count; return n;
end $$;

-- completing production uses BOM components and adds finished goods
create function public.complete_production(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare pl production_plan; b record;
begin
  if not is_admin() then raise exception 'Not allowed'; end if;
  select * into pl from production_plan where id = p_id for update;
  if pl.status = 'done' then raise exception 'Already completed'; end if;
  for b in select bom.*, c.name, c.stock from bom join components c on c.id = bom.component_id where bom.product_id = pl.product_id loop
    if b.stock < b.qty_required * pl.target_qty then raise exception 'Not enough % in stock', b.name; end if;
  end loop;
  for b in select * from bom where product_id = pl.product_id loop
    update components set stock = stock - b.qty_required * pl.target_qty where id = b.component_id;
    insert into inventory_txn(user_id, item_type, item_id, txn_type, qty) values (auth.uid(), 'component', b.component_id, 'issue', -b.qty_required * pl.target_qty);
  end loop;
  update products set stock = stock + pl.target_qty where id = pl.product_id;
  update production_plan set status = 'done' where id = p_id;
end $$;

-- sample data (assumes the sample products from schema.sql: ids 1 and 2 are the steamer and iron)
insert into public.suppliers(name, contact, lead_time_days) values
 ('Steamtech Parts Co.','sales@steamtech.example',14),('HeatCore Industrial','orders@heatcore.example',21),('ClearTank Plastics','hello@cleartank.example',10);
insert into public.components(supplier_id, name, stock, reorder_level, unit_cost) values
 (1,'Steam nozzle',40,100,180),(2,'Heating element',65,150,420),(3,'Water tank',120,100,240);
insert into public.bom(product_id, component_id, qty_required) values (1,1,1),(1,2,1),(1,3,1),(2,1,1),(2,2,1);
insert into public.carriers(name, rate_per_km) values ('Visayas Land Freight',18),('IslandLink Express',22);
update public.products set active = false where name in ('Steam Nozzle','Heating Element 1200W','Water Tank 300 ml');
