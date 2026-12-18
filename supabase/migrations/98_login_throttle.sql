-- Throttle login gagal: kunci sementara setelah 5x salah password.
create table if not exists public.login_throttle (
  email text primary key,
  fail_count integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.login_throttle enable row level security;
-- Tidak ada policy: hanya service role (edge function) yang boleh akses.
