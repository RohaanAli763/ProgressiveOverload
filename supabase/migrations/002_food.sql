-- 002: calorie and protein tracking. Separate from the workout tables; nothing existing changes.
-- food_entries: one row per food eaten. eaten_on is the phone's local date (not UTC).
-- nutrition_goals: one row per user with the calculator answers and the daily goals.
-- Apply by hand in the Supabase SQL editor.

create table if not exists public.food_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  eaten_on date not null,
  meal text not null check (meal in ('breakfast', 'lunch', 'dinner', 'snacks')),
  name text not null,
  calories integer not null check (calories >= 0),
  protein numeric(6,1) check (protein >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.nutrition_goals (
  user_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  sex text not null check (sex in ('male', 'female')),
  birth_year integer not null,
  height_cm numeric(5,1) not null,
  weight_kg numeric(5,1) not null,
  activity text not null check (activity in ('sedentary', 'light', 'moderate', 'very', 'extra')),
  goal text not null check (goal in ('lose', 'maintain', 'build')),
  calorie_goal integer not null,
  protein_goal integer not null,
  updated_at timestamptz not null default now()
);

create index if not exists food_entries_user_eaten_idx on public.food_entries (user_id, eaten_on desc);

drop trigger if exists set_food_entries_updated_at on public.food_entries;
create trigger set_food_entries_updated_at
before update on public.food_entries
for each row execute function public.set_updated_at();

drop trigger if exists set_nutrition_goals_updated_at on public.nutrition_goals;
create trigger set_nutrition_goals_updated_at
before update on public.nutrition_goals
for each row execute function public.set_updated_at();

alter table public.food_entries enable row level security;
alter table public.nutrition_goals enable row level security;

drop policy if exists "food_entries_crud_own" on public.food_entries;
create policy "food_entries_crud_own" on public.food_entries
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "nutrition_goals_crud_own" on public.nutrition_goals;
create policy "nutrition_goals_crud_own" on public.nutrition_goals
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
