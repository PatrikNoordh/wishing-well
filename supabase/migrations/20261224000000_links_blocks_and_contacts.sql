-- =============================================================================
-- Links, blocks and removed contacts
--
--   * A new link, a stopped link and a block also shut out someone who opens the
--     link at the same instant.
--   * "Accept" and "I'll buy it" at the instant of a block leave nothing behind.
--   * Ending a contact also ends the link access between the two.
--   * The names for "Opened by" and "Blocked", never a birthday.
--
-- Two requests at once cannot see each other's uncommitted rows. So each side
-- first takes a lock the other one needs, and reads again once it has it. That
-- rests on READ COMMITTED, which the API runs in: every statement after the lock
-- sees what the other request committed.
--
-- Backwards compatible: no table changes, and every function keeps its signature.
-- =============================================================================

-- One lock for two people, in whichever order they are named, held until the
-- transaction ends. A block takes it, and so does everything a block must not
-- cross: opening a link, accepting an invite and reserving. Take it before any
-- row lock that the block's cleanup could need.
create function public.lock_pair(a uuid, b uuid)
returns void language sql security definer set search_path = public as $$
  select pg_advisory_xact_lock(hashtextextended(least(a, b)::text || greatest(a, b)::text, 0));
$$;

create function public.blocks_lock()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.lock_pair(new.blocker_id, new.blocked_id);
  return new;
end;
$$;

create trigger blocks_lock before insert on public.blocks
  for each row execute function public.blocks_lock();

-- The policy on reservations is checked against what was there when the insert
-- began, so a block committed meanwhile would be missed. This asks again, after
-- the lock. The refusal reads exactly like the policy's own, so it tells a blocked
-- person nothing. An owner passes here, as they can see their own wish, and the
-- policy refuses them, the same whether it is reserved or not.
create function public.reservations_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  owner uuid;
begin
  if new.reserved_by is distinct from auth.uid() then
    return new;
  end if;
  select w.owner_id into owner from public.wishes w where w.id = new.wish_id;
  -- No such wish: there is no pair to lock, and the policy refuses.
  if owner is null then
    return new;
  end if;
  perform public.lock_pair(owner, new.reserved_by);
  if not public.can_view_wish(new.wish_id) then
    raise insufficient_privilege
      using message = 'new row violates row-level security policy for table "reservations"';
  end if;
  return new;
end;
$$;

create trigger reservations_guard before insert on public.reservations
  for each row execute function public.reservations_guard();

-- As before, with the pair's lock before the block is looked for. The lock comes
-- before the invite row too: a block holding it can be waiting for an account
-- deletion that needs that row. Who made an invite never changes.
create or replace function public.accept_invite(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  caller  uuid := auth.uid();
  inviter uuid;
  inv     public.invites%rowtype;
  conn_id uuid;
begin
  if caller is null then
    raise exception 'not_signed_in';
  end if;

  select i.inviter_id into inviter from public.invites i where i.code = p_code;
  if found then
    perform public.lock_pair(inviter, caller);
  end if;
  select * into inv from public.invites where code = p_code for update;
  if not found then
    raise exception 'invite_not_found';
  end if;
  if inv.accepted_at is not null then
    raise exception 'invite_used';
  end if;
  if inv.expires_at <= now() then
    raise exception 'invite_expired';
  end if;
  if inv.inviter_id = caller then
    raise exception 'invite_own';
  end if;
  -- Across a block, the invite looks like it does not exist.
  if public.is_blocked(inv.inviter_id) then
    raise exception 'invite_not_found';
  end if;

  insert into public.connections (user_a, user_b)
  values (least(inv.inviter_id, caller), greatest(inv.inviter_id, caller))
  on conflict (user_a, user_b) do nothing
  returning id into conn_id;
  if conn_id is null then
    raise exception 'already_connected';
  end if;

  update public.invites set accepted_by = caller, accepted_at = now() where id = inv.id;
  return conn_id;
end;
$$;

-- The list and its link are locked until the access is recorded, so "New link",
-- stopping the link and deleting the list wait, and then remove that row too. The
-- list is locked before the link, the order stopping a link takes them in.
create or replace function public.open_list_link(p_code text)
returns table (list_id uuid, owner_id uuid)
language plpgsql security definer set search_path = public as $$
declare
  caller  uuid := auth.uid();
  target  uuid;
  l       public.lists%rowtype;
begin
  if caller is null then
    raise exception 'not_signed_in';
  end if;
  select li.* into l
  from public.list_links k join public.lists li on li.id = k.list_id
  where k.code = p_code;
  if not found then
    raise exception 'link_not_found';
  end if;
  target := l.id;
  perform public.lock_pair(l.owner_id, caller);

  select li.* into l from public.lists li where li.id = target and li.share = 'link' for share;
  if not found or public.is_blocked(l.owner_id) then
    raise exception 'link_not_found';
  end if;
  perform 1 from public.list_links k where k.list_id = target and k.code = p_code for share;
  if not found then
    raise exception 'link_not_found';
  end if;

  if l.owner_id <> caller then
    insert into public.list_link_access (list_id, user_id) values (l.id, caller)
    on conflict do nothing;
  end if;
  return query select l.id, l.owner_id;
end;
$$;

-- As before, and the link access between the two goes too. The link itself keeps
-- working for whoever has it: to shut someone out, make a new link or block them.
create or replace function public.connections_cleanup()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.reservations r
  using public.wishes w
  where r.wish_id = w.id
    and ((r.reserved_by = old.user_a and w.owner_id = old.user_b)
      or (r.reserved_by = old.user_b and w.owner_id = old.user_a));
  delete from public.wish_audience a
  using public.wishes w
  where a.wish_id = w.id
    and ((a.person_id = old.user_a and w.owner_id = old.user_b)
      or (a.person_id = old.user_b and w.owner_id = old.user_a));
  delete from public.list_shares s
  using public.lists l
  where s.list_id = l.id
    and ((s.person_id = old.user_a and l.owner_id = old.user_b)
      or (s.person_id = old.user_b and l.owner_id = old.user_a));
  delete from public.list_link_access a
  using public.lists l
  where a.list_id = l.id
    and ((a.user_id = old.user_a and l.owner_id = old.user_b)
      or (a.user_id = old.user_b and l.owner_id = old.user_a));
  return old;
end;
$$;

-- "Opened by": who has opened a list's link, contact or not. For the list's owner
-- only, and a name only, as their profile may be closed to the owner.
create function public.list_openers(p_list_id uuid)
returns table (user_id uuid, display_name text)
language sql stable security definer set search_path = public as $$
  select a.user_id, p.display_name
  from public.list_link_access a
  join public.profiles p on p.id = a.user_id
  where a.list_id = p_list_id
    and public.owns_list(p_list_id)
    and not public.is_blocked(a.user_id)
  order by a.created_at, a.user_id;
$$;

-- "Blocked": the people the caller has blocked. A block closes their profile to
-- the blocker too, so this gives the name and nothing else.
create function public.blocked_people()
returns table (user_id uuid, display_name text)
language sql stable security definer set search_path = public as $$
  select b.blocked_id, p.display_name
  from public.blocks b
  join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = auth.uid()
  order by p.display_name, b.blocked_id;
$$;

-- Supabase lets every role run a new function, so each one is closed and then
-- opened only where the app needs it.
revoke execute on function
  public.lock_pair(uuid, uuid), public.blocks_lock(), public.reservations_guard(),
  public.list_openers(uuid), public.blocked_people()
  from public, anon, authenticated;
grant execute on function public.list_openers(uuid), public.blocked_people() to authenticated;
