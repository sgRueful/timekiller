-- Таблицы для статистики игр («Паук», FreeCell, «Сапёр», «Сокобан», Runner, «Кирпичи», «Буквоград») и сетевых партий «Буквограда».
-- Скрипт можно выполнять повторно: данные он не трогает, только дополняет таблицы.
-- Вставить целиком в Supabase: SQL Editor → New query → Run.
-- Игра может только добавлять игроков и партии и читать статистику;
-- изменить или удалить чужие записи через публичный ключ нельзя.

create table if not exists public.players (
  id uuid primary key,
  name text not null check (char_length(name) between 1 and 30),
  created_at timestamptz not null default now()
);

create table if not exists public.games (
  id uuid primary key,
  player_id uuid not null references public.players(id),
  suits smallint not null check (suits in (1, 2, 4)),
  won boolean not null,
  score integer not null check (score between -100000 and 100000),
  moves integer not null check (moves between 0 and 100000),
  seconds integer not null check (seconds between 0 and 10000000),
  finished_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- Какая игра: spider, freecell, mines, sokoban, runner, bricks или bukvograd (у старых записей — spider).
-- У «Сапёра» в suits хранится уровень: 1 — новичок, 2 — любитель, 4 — профи.
-- У «Сокобана» в suits — набор уровней (1, 2, 4), в score — номер пройденного уровня.
-- У Runner так же: в suits — набор уровней (1, 2, 4), в score — номер пройденного уровня, в moves — число попыток. У «Кирпичей» (bricks) — то же самое.
-- У «Буквограда» в suits — уровень бота (1, 2, 4) или 3 — партия с друзьями по сети, в score — очки игрока.
alter table public.games add column if not exists game text not null default 'spider';
alter table public.games drop constraint if exists games_game_check;
alter table public.games add constraint games_game_check check (game in ('spider', 'freecell', 'mines', 'sokoban', 'runner', 'bricks', 'bukvograd'));
alter table public.games drop constraint if exists games_suits_check;
alter table public.games add constraint games_suits_check check (suits in (1, 2, 3, 4));

create index if not exists games_player_idx on public.games (player_id);

alter table public.players enable row level security;
alter table public.games enable row level security;

drop policy if exists "read players" on public.players;
drop policy if exists "add players" on public.players;
drop policy if exists "read games" on public.games;
drop policy if exists "add games" on public.games;

create policy "read players" on public.players for select to anon using (true);
create policy "add players" on public.players for insert to anon with check (true);
create policy "read games" on public.games for select to anon using (true);
create policy "add games" on public.games for insert to anon with check (true);

-- Сводка для таблицы рекордов: по игроку, игре и уровню (числу мастей).
-- Один игрок = одно имя: записи с одинаковым именем (регистр и лишние пробелы не важны),
-- созданные на разных устройствах, считаются одним игроком — тем, что появился раньше.
drop view if exists public.stats;
create view public.stats with (security_invoker = on) as
with canon as (
  select p.id,
         first_value(p.id) over w as player_id,
         first_value(p.name) over w as name
  from public.players p
  -- translate — чтобы русские буквы приводились к строчным при любой локали базы
  window w as (partition by lower(translate(regexp_replace(btrim(p.name), '\s+', ' ', 'g'),
    'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ', 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя')) order by p.created_at, p.id)
)
select
  c.player_id,
  c.name,
  g.game,
  g.suits,
  count(*) as games,
  count(*) filter (where g.won) as wins,
  max(g.score) filter (where g.won) as best_score,
  min(g.moves) filter (where g.won) as best_moves,
  min(g.seconds) filter (where g.won) as best_time
from public.games g
join canon c on c.id = g.player_id
group by c.player_id, c.name, g.game, g.suits;

grant select, insert on public.players, public.games to anon;
grant select on public.stats to anon;

-- «Буквоград» по сети: одна строка — одна партия. В state — всё состояние партии (поле, мешок, буквы игроков,
-- очки, журнал ходов), в keys — имена участников в нижнем регистре (по ним игрок находит свои партии).
-- Создать партию можно напрямую, а менять — только через функцию bg_move: она пропускает ход, только если
-- партию с тех пор никто не менял (ver совпадает), и не трогает законченные партии.
create table if not exists public.bg_games (
  id uuid primary key,
  players uuid[] not null,
  names text[] not null check (cardinality(names) between 2 and 4),
  keys text[] not null check (cardinality(keys) between 2 and 4),
  state jsonb not null check (pg_column_size(state) < 200000),
  turn smallint not null default 0,
  ver integer not null default 0,
  over boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bg_games_keys_idx on public.bg_games using gin (keys);

alter table public.bg_games enable row level security;
drop policy if exists "read bg_games" on public.bg_games;
drop policy if exists "add bg_games" on public.bg_games;
create policy "read bg_games" on public.bg_games for select to anon using (true);
create policy "add bg_games" on public.bg_games for insert to anon with check (ver = 0 and not over);

create or replace function public.bg_move(gid uuid, from_ver integer, new_state jsonb, new_turn smallint, is_over boolean)
returns integer language plpgsql security definer set search_path = public as $$
declare v integer;
begin
  if pg_column_size(new_state) >= 200000 then raise exception 'state too big' using errcode = '22001'; end if;
  update public.bg_games
     set state = new_state, turn = new_turn, over = is_over, ver = ver + 1, updated_at = now()
   where id = gid and ver = from_ver and not over
  returning ver into v;
  -- PT409: PostgREST отвечает кодом 409 (код 40001 он принял бы за сбой и стал бы повторять)
  if v is null then raise exception 'conflict' using errcode = 'PT409'; end if;
  return v;
end $$;
revoke all on function public.bg_move(uuid, integer, jsonb, smallint, boolean) from public;
grant execute on function public.bg_move(uuid, integer, jsonb, smallint, boolean) to anon;
grant select, insert on public.bg_games to anon;

-- «Круг»: адрес домашнего компьютера, где лежат фото и переписка. Самих данных здесь нет.
-- Таблица закрыта для чтения: адрес выдаёт krug_get_addr и только тому, кто знает номер «Круга» из приглашения.
-- Строку «Круга» добавляет владелец файлом supabase-register.sql, который создаёт программа.
create table if not exists public.krug_home (
  id uuid primary key,
  secret_hash text not null,          -- sha256 секрета, сам секрет только на домашнем компьютере
  url text,
  seen_at timestamptz
);
alter table public.krug_home enable row level security;
revoke all on public.krug_home from anon;

alter table public.krug_home add column if not exists holder text; -- компьютер, который сейчас ведёт «Круг»

-- Сообщить адрес (версия 1.0, без отметки ведущего). Внешний IP берётся из соединения, если программа не назвала его сама.
create or replace function public.krug_set_addr(home uuid, secret text, port integer, ip text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  h json := nullif(current_setting('request.headers', true), '')::json;
  a inet := coalesce(nullif(ip, ''), h->>'cf-connecting-ip', trim(split_part(h->>'x-forwarded-for', ',', 1)))::inet;
  v text;
begin
  if a is null or family(a) <> 4 or port not between 1 and 65535 then raise exception 'bad address' using errcode = '22023'; end if;
  update public.krug_home k
     set url = 'https://' || host(a) || case when port = 443 then '' else ':' || port end, seen_at = now()
   where k.id = home and k.secret_hash = encode(sha256(convert_to(secret, 'UTF8')), 'hex')
  returning k.url into v;
  if v is null then raise exception 'unknown home' using errcode = 'PT403'; end if; -- PostgREST ответит кодом 403
  return v;
end $$;

-- Стать ведущим и сообщить адрес: внешний IP или туннель. Данные «Круга» могут лежать на двух компьютерах,
-- но работать должен один. Ведущий напоминает о себе раз в 5 минут; через 8 минут тишины его место свободно.
create or replace function public.krug_hold(home uuid, secret text, pc text, port integer, ip text default null, tunnel text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  h json := nullif(current_setting('request.headers', true), '')::json;
  a inet := coalesce(nullif(ip, ''), h->>'cf-connecting-ip', trim(split_part(h->>'x-forwarded-for', ',', 1)))::inet;
  k public.krug_home;
  v text := tunnel;
begin
  if coalesce(length(pc), 0) not between 1 and 100 then raise exception 'bad pc' using errcode = '22023'; end if;
  if v is null then
    if a is null or family(a) <> 4 or port not between 1 and 65535 then raise exception 'bad address' using errcode = '22023'; end if;
    v := 'https://' || host(a) || case when port = 443 then '' else ':' || port end;
  elsif v !~ '^https://[a-z0-9-]+(\.[a-z0-9-]+)+$' or length(v) > 200 then
    raise exception 'bad tunnel' using errcode = '22023';
  end if;
  select * into k from public.krug_home t
   where t.id = home and t.secret_hash = encode(sha256(convert_to(secret, 'UTF8')), 'hex') for update;
  if not found then raise exception 'unknown home' using errcode = 'PT403'; end if;
  if k.holder <> pc and k.seen_at > now() - interval '8 minutes' then
    raise exception '%', k.holder using errcode = 'PT409'; -- PostgREST ответит кодом 409, в message — имя ведущего
  end if;
  update public.krug_home t set url = v, seen_at = now(), holder = pc where t.id = home;
  return v;
end $$;

-- Программа остановлена: место ведущего свободно. Адрес остаётся.
create or replace function public.krug_release(home uuid, secret text, pc text)
returns void language sql security definer set search_path = public as $$
  update public.krug_home t set holder = null
   where t.id = home and t.holder = pc and t.secret_hash = encode(sha256(convert_to(secret, 'UTF8')), 'hex')
$$;
revoke all on function public.krug_hold(uuid, text, text, integer, text, text) from public;
revoke all on function public.krug_release(uuid, text, text) from public;
grant execute on function public.krug_hold(uuid, text, text, integer, text, text) to anon;
grant execute on function public.krug_release(uuid, text, text) to anon;

create or replace function public.krug_get_addr(home uuid)
returns table (url text, seen timestamptz) language sql stable security definer set search_path = public as $$
  select k.url, k.seen_at from public.krug_home k where k.id = home and k.url is not null
$$;
revoke all on function public.krug_set_addr(uuid, text, integer, text) from public;
revoke all on function public.krug_get_addr(uuid) from public;
grant execute on function public.krug_set_addr(uuid, text, integer, text) to anon;
grant execute on function public.krug_get_addr(uuid) to anon;

-- «Круг»: короткие коды приглашений. Хранится отпечаток, сам код Supabase не видит. По коду узнаётся только номер «Круга».
create table if not exists public.krug_code (
  code_hash text primary key check (code_hash ~ '^[0-9a-f]{64}$'),
  home uuid not null references public.krug_home(id) on delete cascade,
  expires_at timestamptz not null
);
alter table public.krug_code enable row level security;
revoke all on public.krug_code from anon;

create or replace function public.krug_add_code(home uuid, secret text, code_hash text, days integer)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.krug_home k where k.id = krug_add_code.home
                 and k.secret_hash = encode(sha256(convert_to(secret, 'UTF8')), 'hex')) then
    raise exception 'unknown home' using errcode = 'PT403';
  end if;
  delete from public.krug_code c where c.expires_at < now();
  insert into public.krug_code values (krug_add_code.code_hash, krug_add_code.home, now() + make_interval(days => least(days, 30)));
end $$;

create or replace function public.krug_find_home(code_hash text)
returns uuid language sql stable security definer set search_path = public as $$
  select c.home from public.krug_code c where c.code_hash = krug_find_home.code_hash and c.expires_at > now()
$$;
revoke all on function public.krug_add_code(uuid, text, text, integer) from public;
revoke all on function public.krug_find_home(text) from public;
grant execute on function public.krug_add_code(uuid, text, text, integer) to anon;
grant execute on function public.krug_find_home(text) to anon;
