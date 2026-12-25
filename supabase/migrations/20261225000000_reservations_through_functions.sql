-- =============================================================================
-- Reservations are read and undone through functions
--
--   * A signed-in person no longer reads or removes rows of the table itself.
--   * reservations_of(), my_reservations() and unreserve_wish() answer what the
--     policies on the table allowed, for the person signed in.
--   * "I'll buy it" is still an insert, asking nothing of the row back.
--   * lists is read by named columns, as profiles, connections and wishes are.
--
-- Backwards compatible: no table changes. The app on main is on mock data, so
-- nothing reads the table today.
-- =============================================================================

-- The three functions look up only what the caller may already know about: their
-- own reservations, and those on wishes they can see. Which ids to look for is
-- settled before reservations is read, in a step the planner cannot merge with it.

-- The reservations on one person's wishes: the caller's own, and the others' on
-- wishes the caller can see. Asking about yourself, or nobody, answers nothing.
create function public.reservations_of(p_owner_id uuid)
returns table (wish_id uuid, reserved_by uuid, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if p_owner_id is null or p_owner_id = auth.uid() then
    return;
  end if;
  return query
    select r.wish_id, r.reserved_by, r.created_at
    from public.reservations r
    where r.wish_id = any (array(
      select w.id from public.wishes w
      where w.owner_id = p_owner_id and public.can_view_wish(w.id)))
    union
    select mine.wish_id, mine.reserved_by, mine.created_at
    from (
      select r.wish_id, r.reserved_by, r.created_at
      from public.reservations r
      where r.reserved_by = auth.uid()
      offset 0
    ) mine
    join public.wishes w on w.id = mine.wish_id
    where w.owner_id = p_owner_id
    order by 3, 1;
end;
$$;

-- What the caller has reserved, also on a wish no longer shared with them.
create function public.my_reservations()
returns table (wish_id uuid, reserved_by uuid, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.wish_id, r.reserved_by, r.created_at
  from public.reservations r
  where r.reserved_by = auth.uid()
  order by r.created_at, r.wish_id;
$$;

-- "Undo". Only the caller's own goes. Anything else, and a wish that does not
-- exist, answers the same: nothing. It is looked for among the caller's own
-- first, and goes no further if it is not there.
create function public.unreserve_wish(p_wish_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_wish_id = any (array(
    select r.wish_id from public.reservations r where r.reserved_by = auth.uid())) then
    delete from public.reservations r
    where r.wish_id = p_wish_id and r.reserved_by = auth.uid();
  end if;
end;
$$;

revoke execute on function
  public.reservations_of(uuid), public.my_reservations(), public.unreserve_wish(uuid)
  from public, anon, authenticated;
grant execute on function
  public.reservations_of(uuid), public.my_reservations(), public.unreserve_wish(uuid)
  to authenticated;

-- The insert stays as granted. The policies for reading and removing rows stay
-- too, and say what the functions above answer, but no one is granted either.
revoke select, delete on public.reservations from authenticated;

revoke select on public.lists from authenticated;
grant select (id, owner_id, is_main, title, share, created_at, updated_at)
  on public.lists to authenticated;
