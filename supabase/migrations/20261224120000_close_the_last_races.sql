-- =============================================================================
-- The last two races
--
--   * "I'll buy it" at the instant a contact is removed leaves no reservation.
--   * Choosing a person for a list or a wish at the instant of a block, or of the
--     contact ending, leaves no choice behind.
--
-- Whatever ends a contact deletes its row: "Remove contact", a block
-- (blocks_cleanup) and an account deletion. So reserving and choosing hold that
-- row until they are done. An ending that comes later waits, and then removes
-- what they wrote (connections_cleanup). One that came first is waited for, and
-- they look again. As before, this rests on READ COMMITTED.
--
-- Backwards compatible: no table changes, and every function keeps its signature.
-- =============================================================================

-- Are the two contacts? Asked so that the answer holds until the transaction
-- ends. The profiles come first: an account deletion holds the profile and then
-- ends the contacts, and the row written next needs the profile too, so the other
-- order could leave the two waiting for each other.
create function public.hold_contact(a uuid, b uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.profiles p where p.id in (a, b) for key share;
  perform 1 from public.connections c
  where c.user_a = least(a, b) and c.user_b = greatest(a, b)
  for share;
  return found;
end;
$$;

-- As before, and the contact is held too. Someone who sees the wish another way,
-- such as through a list link, is not a contact and passes on that.
create or replace function public.reservations_guard()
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
  perform public.hold_contact(owner, new.reserved_by);
  if not public.can_view_wish(new.wish_id) then
    raise insufficient_privilege
      using message = 'new row violates row-level security policy for table "reservations"';
  end if;
  return new;
end;
$$;

-- The policies on the chosen people ask for a contact as things were when the
-- insert began. These ask again, holding the contact, and refuse in the policy's
-- own words. Anyone but the owner is left to the policy.
create function public.list_shares_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  owner uuid;
begin
  select l.owner_id into owner from public.lists l where l.id = new.list_id;
  if owner = auth.uid() and not public.hold_contact(owner, new.person_id) then
    raise insufficient_privilege
      using message = 'new row violates row-level security policy for table "list_shares"';
  end if;
  return new;
end;
$$;

create trigger list_shares_guard before insert on public.list_shares
  for each row execute function public.list_shares_guard();

create function public.wish_audience_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  owner uuid;
begin
  select w.owner_id into owner from public.wishes w where w.id = new.wish_id;
  if owner = auth.uid() and not public.hold_contact(owner, new.person_id) then
    raise insufficient_privilege
      using message = 'new row violates row-level security policy for table "wish_audience"';
  end if;
  return new;
end;
$$;

create trigger wish_audience_guard before insert on public.wish_audience
  for each row execute function public.wish_audience_guard();

revoke execute on function
  public.hold_contact(uuid, uuid), public.list_shares_guard(), public.wish_audience_guard()
  from public, anon, authenticated;
