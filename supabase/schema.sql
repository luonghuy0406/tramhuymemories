-- Chạy một lần trong Supabase > SQL Editor.

create table if not exists public.moments (
  id         uuid primary key,
  name       text not null check (char_length(name) between 1 and 40),
  message    text not null default '' check (char_length(message) <= 160),
  width      integer not null check (width > 0),
  height     integer not null check (height > 0),
  created_at timestamptz not null default now()
);

create index if not exists moments_created_at_idx on public.moments (created_at desc);

-- Bật RLS và không tạo policy nào: trình duyệt không thể đọc/ghi trực tiếp,
-- mọi thao tác đều đi qua server Next.js bằng secret key.
alter table public.moments enable row level security;
grant select, insert, delete on public.moments to service_role;

-- Bucket công khai để đọc ảnh qua CDN (đường dẫn là UUID ngẫu nhiên).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('moments', 'moments', true, 3145728, array['image/jpeg'])
on conflict (id) do nothing;
