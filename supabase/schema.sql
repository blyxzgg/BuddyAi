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

-- Shared room AI chat migration.
create table if not exists public.ai_room_members (
  room_id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  peer_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id),
  check (user_id <> peer_id),
  check (room_id = least(user_id::text, peer_id::text) || '-' || greatest(user_id::text, peer_id::text))
);

create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  room_id text not null,
  sender_id uuid references auth.users (id) on delete cascade,
  sender_name text not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 8000),
  created_at timestamptz not null default now(),
  check ((role = 'user' and sender_id is not null) or (role = 'assistant' and sender_id is null))
);

create index if not exists ai_messages_room_created_idx
  on public.ai_messages (room_id, created_at);

create or replace function public.set_ai_message_sender_name()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  if new.role = 'assistant' then
    new.sender_name := 'AI Buddy';
  else
    select coalesce(
      nullif(btrim(raw_user_meta_data->>'full_name'), ''),
      nullif(split_part(coalesce(email, ''), '@', 1), ''),
      'Student'
    )
    into new.sender_name
    from auth.users
    where id = new.sender_id;
  end if;
  return new;
end;
$$;

revoke all on function public.set_ai_message_sender_name() from public;

drop trigger if exists set_ai_message_sender_name on public.ai_messages;
create trigger set_ai_message_sender_name
  before insert on public.ai_messages
  for each row execute function public.set_ai_message_sender_name();

create table if not exists public.ai_room_generations (
  room_id text primary key,
  request_id uuid not null,
  requested_by uuid references auth.users (id) on delete set null,
  status text not null check (status in ('idle', 'generating')),
  updated_at timestamptz not null default now()
);

alter table public.ai_room_members enable row level security;
alter table public.ai_messages enable row level security;
alter table public.ai_room_generations enable row level security;

create or replace function public.is_ai_room_participant(p_room_id text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.ai_room_members as me
    join public.ai_room_members as peer
      on peer.room_id = me.room_id
     and peer.user_id = me.peer_id
     and peer.peer_id = me.user_id
    where me.room_id = p_room_id
      and me.user_id = auth.uid()
  );
$$;

revoke all on function public.is_ai_room_participant(text) from public;
grant execute on function public.is_ai_room_participant(text) to authenticated;

drop policy if exists "Room members can view their own and mutual membership" on public.ai_room_members;
create policy "Room members can view their own and mutual membership"
  on public.ai_room_members for select
  to authenticated
  using (user_id = auth.uid() or public.is_ai_room_participant(room_id));

drop policy if exists "Users can join their own matched room" on public.ai_room_members;
create policy "Users can join their own matched room"
  on public.ai_room_members for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Matched room members can read AI messages" on public.ai_messages;
create policy "Matched room members can read AI messages"
  on public.ai_messages for select
  to authenticated
  using (public.is_ai_room_participant(room_id));

drop policy if exists "Matched room members can add their own prompts" on public.ai_messages;
create policy "Matched room members can add their own prompts"
  on public.ai_messages for insert
  to authenticated
  with check (
    role = 'user'
    and sender_id = auth.uid()
    and public.is_ai_room_participant(room_id)
  );

drop policy if exists "Matched room members can read generation status" on public.ai_room_generations;
create policy "Matched room members can read generation status"
  on public.ai_room_generations for select
  to authenticated
  using (public.is_ai_room_participant(room_id));

create or replace function public.claim_ai_generation(p_room_id text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  claim_id uuid := gen_random_uuid();
  claimed_id uuid;
begin
  if auth.uid() is null or not public.is_ai_room_participant(p_room_id) then
    raise exception 'You are not a member of this study room.';
  end if;

  insert into public.ai_room_generations (room_id, request_id, requested_by, status, updated_at)
  values (p_room_id, claim_id, auth.uid(), 'generating', now())
  on conflict (room_id) do update
    set request_id = excluded.request_id,
        requested_by = excluded.requested_by,
        status = 'generating',
        updated_at = now()
    where public.ai_room_generations.status = 'idle'
       or public.ai_room_generations.updated_at < now() - interval '5 minutes'
  returning request_id into claimed_id;

  return claimed_id;
end;
$$;

create or replace function public.complete_ai_generation(p_room_id text, p_request_id uuid, p_content text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  message_id uuid;
begin
  if auth.uid() is null
    or char_length(trim(p_content)) not between 1 and 8000 then
    raise exception 'This AI response cannot be completed.';
  end if;

  perform 1
  from public.ai_room_generations
  where room_id = p_room_id
    and request_id = p_request_id
    and requested_by = auth.uid()
    and status = 'generating'
  for update;
  if not found then
    raise exception 'This AI response cannot be completed.';
  end if;

  insert into public.ai_messages (room_id, sender_id, sender_name, role, content)
  values (p_room_id, null, 'AI Buddy', 'assistant', trim(p_content))
  returning id into message_id;

  update public.ai_room_generations
  set requested_by = null, status = 'idle', updated_at = now()
  where room_id = p_room_id and request_id = p_request_id;

  return message_id;
end;
$$;

create or replace function public.release_ai_generation(p_room_id text, p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.ai_room_generations
  set requested_by = null, status = 'idle', updated_at = now()
  where room_id = p_room_id
    and request_id = p_request_id
    and requested_by = auth.uid()
    and status = 'generating';
end;
$$;

revoke all on function public.claim_ai_generation(text) from public;
revoke all on function public.complete_ai_generation(text, uuid, text) from public;
revoke all on function public.release_ai_generation(text, uuid) from public;
grant execute on function public.claim_ai_generation(text) to authenticated;
grant execute on function public.complete_ai_generation(text, uuid, text) to authenticated;
grant execute on function public.release_ai_generation(text, uuid) to authenticated;
grant select, insert on public.ai_room_members, public.ai_messages to authenticated;
grant select on public.ai_room_generations to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ai_room_members'
  ) then
    alter publication supabase_realtime add table public.ai_room_members;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ai_messages'
  ) then
    alter publication supabase_realtime add table public.ai_messages;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ai_room_generations'
  ) then
    alter publication supabase_realtime add table public.ai_room_generations;
  end if;
end;
$$;
