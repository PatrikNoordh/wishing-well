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

-- The reservations on one person's wishes: the caller's own, and the others' on
-- wishes the caller can see. Asking about yourself answers nothing.
create function public.reservations_of(p_owner_id uuid)
returns table (wish_id uuid, reserved_by uuid, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.wish_id, r.reserved_by, r.created_at
  from public.reservations r
  join public.wishes w on w.id = r.wish_id
  where p_owner_id is distinct from auth.uid()
    and w.owner_id = p_owner_id
    and (r.reserved_by = auth.uid() or public.can_view_wish(r.wish_id))
  order by r.created_at, r.wish_id;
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
-- exist, answers the same: nothing.
create function public.unreserve_wish(p_wish_id uuid)
returns void language sql security definer set search_path = public as $$
  delete from public.reservations r
  where r.wish_id = p_wish_id and r.reserved_by = auth.uid();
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
