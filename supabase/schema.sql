create table if not exists public.study_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text not null,
  subject text not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 8000),
  created_at timestamptz not null default now()
);

create index if not exists study_messages_user_subject_created_idx
  on public.study_messages (user_id, subject, created_at desc);

alter table public.study_messages enable row level security;

drop policy if exists "Students read their own study messages" on public.study_messages;
create policy "Students read their own study messages"
  on public.study_messages for select
  using (auth.uid() = user_id);

drop policy if exists "Students add their own study messages" on public.study_messages;
create policy "Students add their own study messages"
  on public.study_messages for insert
  with check (auth.uid() = user_id);
