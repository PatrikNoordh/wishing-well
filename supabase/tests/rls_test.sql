-- =============================================================================
-- Wishing Well — RLS tests
--
-- Runs in one transaction and rolls back, so it leaves no data behind.
-- Works in the Supabase SQL Editor, and against a plain Postgres after
-- supabase/tests/local_stub.sql and the migrations (that is how CI runs it).
-- Each check raises an exception on failure. "OK <n>" notices mean the check passed.
--
-- People:
--   A  Anna   the owner of the wishes
--   B  Bo     A's contact (gets one wish only he may see)
--   C  Cleo   A's contact (chosen for the category "Home decor")
--   E  Eva    A's contact
--   D  Dan    a stranger to A (a contact of E)
-- After check 34 has deleted A, the checks on removed contacts and names go on with B to E.
-- What two sessions can do at once is in race_test.sh.
--
-- A's wishes and lists (built in section "wishes and lists"):
--   main list "All"    every wish; private at first, later shared with all contacts
--   "Christmas"        shared with all contacts: Lamp, Book, Intimate, Secret
--   "Home decor"       shared with C only:       Lamp
--   "Present for Bo"   private:                  Present
--   Sofa               in no category
--   Intimate           audience 'people': only B
--   Secret             audience 'only_me'
-- Ids and invite codes are kept in test.* settings, so a check signed in as one
-- person can name another person's rows.
-- =============================================================================
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local', '{"display_name":"Anna"}'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local', '{"display_name":"Bo"}'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test.local', '{"display_name":"Cleo"}'),
  ('00000000-0000-0000-0000-00000000000d', 'd@test.local', '{"display_name":"Dan"}'),
  ('00000000-0000-0000-0000-00000000000e', 'e@test.local', '{}');

select set_config('test.a', '00000000-0000-0000-0000-00000000000a', true),
       set_config('test.b', '00000000-0000-0000-0000-00000000000b', true),
       set_config('test.c', '00000000-0000-0000-0000-00000000000c', true),
       set_config('test.d', '00000000-0000-0000-0000-00000000000d', true),
       set_config('test.e', '00000000-0000-0000-0000-00000000000e', true);

-- 1. A profile and a private main list per user, no email column
do $$ begin
  assert (select count(*) from public.profiles) = 5, 'five profiles';
  assert (select display_name from public.profiles where id = current_setting('test.a')::uuid) = 'Anna', 'name copied';
  assert (select display_name from public.profiles where id = current_setting('test.e')::uuid) = '', 'empty name allowed';
  assert (select count(*) from public.lists where is_main and share = 'private' and title is null) = 5,
    'every user has one private main list';
  assert not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'email'
  ), 'profiles has no email';
  raise notice 'OK 1: every new user gets a profile without email and a private main list';
end $$;

-- 2. anon has nothing
do $$ begin
  assert not exists (
    select 1 from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'anon'
  ), 'anon has a table privilege';
  assert not has_function_privilege('anon', 'public.accept_invite(text)', 'execute'), 'anon can accept invites';
  assert not has_function_privilege('anon', 'public.preview_invite(text)', 'execute'), 'anon can preview invites';
  assert not has_function_privilege('authenticated', 'public.handle_new_user()', 'execute'), 'trigger function executable';
  raise notice 'OK 2: anon has no table or function privileges';
end $$;

-- ---------------------------------------------------------------- invites
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
insert into public.invites default values;
insert into public.invites default values;
insert into public.invites default values;
insert into public.invites default values;
insert into public.invites default values;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated"}', true);
insert into public.invites default values;
insert into public.invites default values;
reset role;

select set_config('test.code_b', (select code from public.invites where inviter_id = current_setting('test.a')::uuid order by id offset 0 limit 1), true),
       set_config('test.code_c', (select code from public.invites where inviter_id = current_setting('test.a')::uuid order by id offset 1 limit 1), true),
       set_config('test.code_e', (select code from public.invites where inviter_id = current_setting('test.a')::uuid order by id offset 2 limit 1), true),
       set_config('test.code_expired', (select code from public.invites where inviter_id = current_setting('test.a')::uuid order by id offset 3 limit 1), true),
       set_config('test.code_d', (select code from public.invites where inviter_id = current_setting('test.e')::uuid order by id offset 0 limit 1), true),
       set_config('test.code_d2', (select code from public.invites where inviter_id = current_setting('test.e')::uuid order by id offset 1 limit 1), true);
update public.invites set expires_at = created_at - interval '1 minute' where code = current_setting('test.code_expired');

do $$ begin
  assert length(current_setting('test.code_b')) = 32, 'code is 32 characters';
  assert current_setting('test.code_b') <> current_setting('test.code_c'), 'codes differ';
  raise notice 'OK 3: invites get an inviter from the session and a random code';
end $$;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
do $$ declare msg text; bad boolean := false; begin
  assert (select count(*) from public.invites) = 5, 'A sees own five invites';
  begin
    perform public.accept_invite(current_setting('test.code_b'));
  exception when raise_exception then msg := sqlerrm;
  end;
  assert msg = 'invite_own', 'A accepted own invite: ' || coalesce(msg, 'no error');
  begin
    insert into public.invites (expires_at) values (now() + interval '30 days');
  exception when check_violation then bad := true;
  end;
  assert bad, 'an invite lasting 30 days';
  raise notice 'OK 4: the inviter sees their invites, cannot accept their own or make one last longer than 7 days';
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
do $$ declare blocked boolean := false; msg text; begin
  assert (select count(*) from public.invites) = 0, 'B sees A''s invites';
  begin
    insert into public.invites (inviter_id) values (current_setting('test.a')::uuid);
  exception when insufficient_privilege then blocked := true;
  end;
  assert blocked, 'B created an invite in A''s name';
  assert (select inviter_name from public.preview_invite(current_setting('test.code_b'))) = 'Anna', 'preview name';
  assert not exists (select 1 from public.preview_invite('nope')), 'preview of unknown code';
  assert not exists (select 1 from public.preview_invite(current_setting('test.code_expired'))), 'preview of expired code';
  begin
    perform public.accept_invite('nope');
  exception when raise_exception then msg := sqlerrm;
  end;
  assert msg = 'invite_not_found', 'unknown code: ' || coalesce(msg, 'no error');
  raise notice 'OK 5: others cannot read or forge invites; preview shows the name only for a valid code';
end $$;

-- B, C and E accept A's invites; D accepts E's.
select public.accept_invite(current_setting('test.code_b'));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select public.accept_invite(current_setting('test.code_c'));
do $$ declare msg text; begin
  begin
    perform public.accept_invite(current_setting('test.code_b'));
  exception when raise_exception then msg := sqlerrm;
  end;
  assert msg = 'invite_used', 'used code: ' || coalesce(msg, 'no error');
  msg := null;
  begin
    perform public.accept_invite(current_setting('test.code_expired'));
  exception when raise_exception then msg := sqlerrm;
  end;
  assert msg = 'invite_expired', 'expired code: ' || coalesce(msg, 'no error');
  raise notice 'OK 6: a used or expired invite cannot be accepted';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated"}', true);
select public.accept_invite(current_setting('test.code_e'));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
select public.accept_invite(current_setting('test.code_d'));

do $$ declare msg text; begin
  begin
    perform public.accept_invite(current_setting('test.code_d2'));
  exception when raise_exception then msg := sqlerrm;
  end;
  assert msg = 'already_connected', 'second invite: ' || coalesce(msg, 'no error');
  reset role;
  assert (select count(*) from public.connections) = 4, 'four connections';
  assert (select accepted_by from public.invites where code = current_setting('test.code_b'))
         = current_setting('test.b')::uuid, 'accepted_by set';
  assert (select accepted_at from public.invites where code = current_setting('test.code_d2')) is null,
    'refused invite marked used';
  raise notice 'OK 7: accepting makes two people contacts once, and marks the invite used';
end $$;

-- ---------------------------------------------------------------- contacts and profiles
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
do $$ declare blocked boolean := false; begin
  assert (select count(*) from public.profiles) = 2, 'D sees D and E';
  assert not exists (select 1 from public.profiles where id = current_setting('test.a')::uuid), 'D sees A';
  begin
    insert into public.connections (user_a, user_b)
    values (current_setting('test.a')::uuid, current_setting('test.d')::uuid);
  exception when insufficient_privilege then blocked := true;
  end;
  assert blocked, 'D connected itself to A';
  raise notice 'OK 8: a stranger sees no profile of A and cannot create a connection directly';
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
do $$ begin
  assert (select count(*) from public.connections) = 1, 'B sees one connection';
  assert (select count(*) from public.profiles) = 2, 'B sees A and B, not C';
  update public.profiles set display_name = 'hacked' where id = current_setting('test.a')::uuid;
  update public.profiles set display_name = 'Bosse' where id = current_setting('test.b')::uuid;
  reset role;
  assert (select display_name from public.profiles where id = current_setting('test.a')::uuid) = 'Anna', 'B renamed A';
  assert (select display_name from public.profiles where id = current_setting('test.b')::uuid) = 'Bosse', 'B renamed self';
  raise notice 'OK 9: people see their own and their contacts'' profiles, and change only their own';
end $$;

-- ---------------------------------------------------------------- wishes and lists
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
insert into public.lists (title) values ('Christmas'), ('Home decor'), ('Present for Bo');
insert into public.wishes (title, image_path) values
  ('Lamp', '00000000-0000-0000-0000-00000000000a/lamp.jpg');
insert into public.wishes (title) values ('Book'), ('Sofa'), ('Present');
insert into public.wishes (title, audience, image_path) values
  ('Intimate', 'people', '00000000-0000-0000-0000-00000000000a/intimate.jpg'),
  ('Secret', 'only_me', null);
insert into storage.objects (bucket_id, name) values
  ('wish-images', '00000000-0000-0000-0000-00000000000a/lamp.jpg'),
  ('wish-images', '00000000-0000-0000-0000-00000000000a/intimate.jpg'),
  ('wish-images', '00000000-0000-0000-0000-00000000000a/unused.jpg');
reset role;
select set_config('test.l_main',      (select id::text from public.lists where owner_id = current_setting('test.a')::uuid and is_main), true),
       set_config('test.l_christmas', (select id::text from public.lists where title = 'Christmas'), true),
       set_config('test.l_home',      (select id::text from public.lists where title = 'Home decor'), true),
       set_config('test.l_present',   (select id::text from public.lists where title = 'Present for Bo'), true),
       set_config('test.w_lamp',      (select id::text from public.wishes where title = 'Lamp'), true),
       set_config('test.w_book',      (select id::text from public.wishes where title = 'Book'), true),
       set_config('test.w_sofa',      (select id::text from public.wishes where title = 'Sofa'), true),
       set_config('test.w_present',   (select id::text from public.wishes where title = 'Present'), true),
       set_config('test.w_intimate',  (select id::text from public.wishes where title = 'Intimate'), true),
       set_config('test.w_secret',    (select id::text from public.wishes where title = 'Secret'), true);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
insert into public.list_items (list_id, wish_id) values
  (current_setting('test.l_christmas')::uuid, current_setting('test.w_lamp')::uuid),
  (current_setting('test.l_christmas')::uuid, current_setting('test.w_book')::uuid),
  (current_setting('test.l_christmas')::uuid, current_setting('test.w_intimate')::uuid),
  (current_setting('test.l_christmas')::uuid, current_setting('test.w_secret')::uuid),
  (current_setting('test.l_home')::uuid,      current_setting('test.w_lamp')::uuid),
  (current_setting('test.l_present')::uuid,   current_setting('test.w_present')::uuid);
insert into public.wish_audience (wish_id, person_id) values
  (current_setting('test.w_intimate')::uuid, current_setting('test.b')::uuid);

-- 10. Private by default: nothing is shared yet.
do $$ begin
  assert (select count(*) from public.wishes) = 6, 'owner sees all six wishes';
  assert (select count(*) from public.lists) = 4, 'owner sees main list and three categories';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
do $$ begin
  assert not exists (select 1 from public.wishes where owner_id = current_setting('test.a')::uuid), 'C sees an unshared wish';
  assert not exists (select 1 from public.lists where owner_id = current_setting('test.a')::uuid), 'C sees an unshared list';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
do $$ begin
  assert (select array_agg(title) from public.wishes where owner_id = current_setting('test.a')::uuid) = array['Intimate'],
    'B sees more than the one wish chosen for him';
  assert not exists (select 1 from public.lists where owner_id = current_setting('test.a')::uuid), 'B sees an unshared list';
  raise notice 'OK 10: everything is private until it is shared; a wish chosen for one person is seen by that person alone';
end $$;

-- A shares "Christmas" with all contacts and "Home decor" with C.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
update public.lists set share = 'contacts' where id = current_setting('test.l_christmas')::uuid;
update public.lists set share = 'people' where id = current_setting('test.l_home')::uuid;
insert into public.list_shares (list_id, person_id) values
  (current_setting('test.l_home')::uuid,      current_setting('test.c')::uuid);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
do $$ begin
  assert (select count(*) from public.wishes where owner_id = current_setting('test.a')::uuid) = 3, 'B: Lamp, Book, Intimate';
  assert exists (select 1 from public.wishes where title = 'Intimate'), 'B misses the wish chosen for him';
  assert (select array_agg(title order by title) from public.lists where owner_id = current_setting('test.a')::uuid)
         = array['Christmas'], 'B sees other list names than Christmas';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
do $$ begin
  assert (select array_agg(title order by title) from public.wishes where owner_id = current_setting('test.a')::uuid)
         = array['Book', 'Lamp'], 'C sees other wishes than Book and Lamp';
  assert (select array_agg(title order by title) from public.lists where owner_id = current_setting('test.a')::uuid)
         = array['Christmas', 'Home decor'], 'C sees other lists than Christmas and Home decor';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
do $$ begin
  assert not exists (select 1 from public.wishes where owner_id = current_setting('test.a')::uuid), 'stranger sees a wish';
  assert not exists (select 1 from public.lists where owner_id = current_setting('test.a')::uuid), 'stranger sees a list';
  raise notice 'OK 11: a shared category shows its wishes and its name to those it is shared with, and nothing else';
end $$;

-- A shares the main list "All" with all contacts.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
update public.lists set share = 'contacts' where id = current_setting('test.l_main')::uuid;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
do $$ begin
  assert (select array_agg(title order by title) from public.wishes where owner_id = current_setting('test.a')::uuid)
         = array['Book', 'Lamp', 'Present', 'Sofa'], 'C with All shared';
  assert not exists (select 1 from public.lists where title = 'Present for Bo'), 'C sees the name of a private category';
  raise notice 'OK 12: sharing "All" shows every wish that follows its lists, but no private category name';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
do $$ begin
  assert (select array_agg(title order by title) from public.wishes where owner_id = current_setting('test.a')::uuid)
         = array['Book', 'Intimate', 'Lamp', 'Present', 'Sofa'], 'B with All shared';
  assert not exists (select 1 from public.lists where title = 'Present for Bo'), 'B sees the category about his present';
  assert not exists (select 1 from public.list_items where list_id = current_setting('test.l_present')::uuid),
    'B sees that his present is in a private category';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated"}', true);
do $$ begin
  assert not exists (select 1 from public.wishes where title in ('Intimate', 'Secret')), 'E sees Intimate or Secret';
  raise notice 'OK 13: a wish for chosen people and a wish for only me stay hidden from everyone else, even in shared lists';
end $$;

-- What is in a shared list is visible only wish by wish.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
do $$ begin
  assert (select count(*) from public.list_items where list_id = current_setting('test.l_christmas')::uuid) = 2,
    'C sees Christmas items she cannot see the wish of';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
do $$ begin
  assert (select count(*) from public.list_items where list_id = current_setting('test.l_christmas')::uuid) = 3,
    'B sees other Christmas items than Lamp, Book and Intimate';
  raise notice 'OK 14: a list''s items are visible only for wishes the person may see';
end $$;

-- Who is chosen is the owner's business alone, and only contacts can be chosen.
do $$ declare blocked boolean := false; n int; begin
  -- as B
  assert (select count(*) from public.list_shares) = 0, 'B sees list shares';
  assert (select count(*) from public.wish_audience) = 0, 'B sees wish audiences';
  begin
    insert into public.list_shares (list_id, person_id)
    values (current_setting('test.l_present')::uuid, current_setting('test.b')::uuid);
  exception when insufficient_privilege then blocked := true;
  end;
  assert blocked, 'B shared A''s list with himself';
  delete from public.wish_audience;
  get diagnostics n = row_count;
  assert n = 0, 'B changed an audience';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
do $$ declare blocked boolean := false; begin
  begin
    insert into public.list_shares (list_id, person_id)
    values (current_setting('test.l_home')::uuid, current_setting('test.d')::uuid);
  exception when insufficient_privilege then blocked := true;
  end;
  assert blocked, 'A shared a list with a stranger';
  blocked := false;
  begin
    insert into public.wish_audience (wish_id, person_id)
    values (current_setting('test.w_intimate')::uuid, current_setting('test.d')::uuid);
  exception when insufficient_privilege then blocked := true;
  end;
  assert blocked, 'A chose a stranger for a wish';
  raise notice 'OK 15: only the owner sees and changes who is chosen, and only among their contacts';
end $$;

-- ---------------------------------------------------------------- writes
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
insert into public.lists (title) values ('Bo''s list');
insert into public.wishes (title) values ('Bo''s wish');
reset role;
select set_config('test.l_bo', (select id::text from public.lists where title = 'Bo''s list'), true),
       set_config('test.w_bo', (select id::text from public.wishes where title = 'Bo''s wish'), true);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);

do $$ declare blocked boolean; n int; begin
  update public.lists set title = 'hacked' where id = current_setting('test.l_christmas')::uuid;
  update public.wishes set title = 'hacked' where id = current_setting('test.w_lamp')::uuid;
  delete from public.wishes where id = current_setting('test.w_book')::uuid;
  delete from public.lists where id = current_setting('test.l_christmas')::uuid;
  delete from public.list_items where list_id = current_setting('test.l_christmas')::uuid;
  get diagnostics n = row_count;
  assert n = 0, 'B removed items from A''s list';
  blocked := false;
  begin
    insert into public.list_items (list_id, wish_id) values (current_setting('test.l_christmas')::uuid, current_setting('test.w_bo')::uuid);
  exception
    when insufficient_privilege then blocked := true;
    when raise_exception then blocked := sqlerrm = 'owner_mismatch';
  end;
  assert blocked, 'B put his wish in A''s list';
  blocked := false;
  begin
    insert into public.list_items (list_id, wish_id) values (current_setting('test.l_bo')::uuid, current_setting('test.w_lamp')::uuid);
  exception
    when insufficient_privilege then blocked := true;
    when raise_exception then blocked := sqlerrm = 'owner_mismatch';
  end;
  assert blocked, 'B put A''s wish in his list';
  blocked := false;
  begin
    insert into public.wishes (owner_id, title) values (current_setting('test.a')::uuid, 'planted');
  exception when insufficient_privilege then blocked := true;
  end;
  assert blocked, 'B chose a wish''s owner';
  reset role;
  assert not exists (select 1 from public.lists where title = 'hacked'), 'B renamed A''s list';
  assert not exists (select 1 from public.wishes where title in ('hacked', 'planted')), 'B changed A''s wishes';
  assert (select count(*) from public.wishes where owner_id = current_setting('test.a')::uuid) = 6, 'B deleted A''s wish';
  assert (select count(*) from public.lists where owner_id = current_setting('test.a')::uuid) = 4, 'B deleted A''s list';
  raise notice 'OK 16: others cannot change, delete or fill A''s lists and wishes, or choose a wish''s owner';
end $$;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
do $$ declare msg text; blocked boolean := false; begin
  begin
    insert into public.list_items (list_id, wish_id) values (current_setting('test.l_main')::uuid, current_setting('test.w_sofa')::uuid);
  exception when raise_exception then msg := sqlerrm;
  end;
  assert msg = 'main_list_has_no_items', 'item in main list: ' || coalesce(msg, 'no error');
  msg := null;
  begin
    delete from public.lists where id = current_setting('test.l_main')::uuid;
  exception when raise_exception then msg := sqlerrm;
  end;
  assert msg = 'main_list_protected', 'main list deleted: ' || coalesce(msg, 'no error');
  begin
    update public.lists set title = 'All mine' where id = current_setting('test.l_main')::uuid;
  exception when check_violation then blocked := true;
  end;
  assert blocked, 'main list got a title';
  blocked := false;
  begin
    update public.lists set is_main = false where id = current_setting('test.l_main')::uuid;
  exception when insufficient_privilege then blocked := true;
  end;
  assert blocked, 'main list stopped being main';
  msg := null;
  begin
    update public.wishes set image_path = '00000000-0000-0000-0000-00000000000b/x.jpg' where id = current_setting('test.w_sofa')::uuid;
  exception when raise_exception then msg := sqlerrm;
  end;
  assert msg = 'image_path_not_owned', 'photo outside own folder: ' || coalesce(msg, 'no error');
  raise notice 'OK 17: the main list stays, holds no items and has no title; a photo must be in the owner''s folder';
end $$;

-- ---------------------------------------------------------------- reservations
-- C reserves Lamp. B reserves Book and Intimate.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
insert into public.reservations (wish_id) values (current_setting('test.w_lamp')::uuid);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
insert into public.reservations (wish_id) values (current_setting('test.w_book')::uuid),
                                                 (current_setting('test.w_intimate')::uuid);
reset role;
update public.reservations set created_at = timestamptz '2020-01-01' + (case wish_id
  when current_setting('test.w_lamp')::uuid then 1 when current_setting('test.w_book')::uuid then 2 else 3 end)
  * interval '1 day';
create temp table t_reserved on commit drop as select * from public.reservations;
grant select on t_reserved to authenticated;
set local role authenticated;
do $$ begin
  assert (select count(*) from public.reservations_of(current_setting('test.a')::uuid)) = 3
    and not exists (select * from t_reserved except select * from public.reservations_of(current_setting('test.a')::uuid)),
    'B does not get all three reservations as they are';
  assert (select count(*) from public.my_reservations()) = 2
    and not exists (select * from t_reserved where reserved_by = current_setting('test.b')::uuid
                    except select * from public.my_reservations()),
    'B does not get his own two as they are';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
do $$ begin
  assert (select count(*) from public.reservations_of(current_setting('test.a')::uuid)) = 2
    and not exists (select * from t_reserved where wish_id <> current_setting('test.w_intimate')::uuid
                    except select * from public.reservations_of(current_setting('test.a')::uuid)),
    'C sees Lamp and Book, not the hidden Intimate';
  assert (select count(*) from public.my_reservations()) = 1
    and not exists (select * from t_reserved where reserved_by = current_setting('test.c')::uuid
                    except select * from public.my_reservations()),
    'C does not get her own, and only that';
  raise notice 'OK 18: others see a reservation exactly when they can see the wish';
end $$;

-- The heart of the app: the owner never sees a reservation on their own wishes.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
do $$ begin
  assert (select count(*) from public.reservations_of(current_setting('test.a')::uuid)) = 0, 'owner sees reservations';
  assert (select count(*) from public.my_reservations()) = 0, 'owner gets reservations as their own';
  reset role;
  assert (select count(*) from public.reservations) = 3, 'nothing was reserved, so nothing was hidden';
  raise notice 'OK 19: the owner sees no reservation on their own wishes';
end $$;
set local role authenticated;

do $$ declare blocked boolean; begin
  -- Not even by trying to reserve: the same refusal whether the wish is reserved or not.
  blocked := false;
  begin
    insert into public.reservations (wish_id) values (current_setting('test.w_lamp')::uuid) on conflict do nothing;
  exception when insufficient_privilege then blocked := true;
  end;
  assert blocked, 'owner probed a reserved wish';
  blocked := false;
  begin
    insert into public.reservations (wish_id) values (current_setting('test.w_sofa')::uuid) on conflict do nothing;
  exception when insufficient_privilege then blocked := true;
  end;
  assert blocked, 'owner reserved an unreserved own wish';
  -- "Undo" answers the same for a taken wish, a free one and no wish at all.
  perform public.unreserve_wish(current_setting('test.w_lamp')::uuid);
  perform public.unreserve_wish(current_setting('test.w_sofa')::uuid);
  perform public.unreserve_wish(gen_random_uuid());
  reset role;
  assert exists (select 1 from public.reservations where wish_id = current_setting('test.w_lamp')::uuid),
    'owner removed a reservation';
  raise notice 'OK 20: the owner cannot reserve, probe or remove reservations on their own wishes';
end $$;
set local role authenticated;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
do $$ declare blocked boolean := false; dup boolean := false; begin
  begin
    insert into public.reservations (wish_id) values (current_setting('test.w_secret')::uuid);
  exception when insufficient_privilege then blocked := true;
  end;
  assert blocked, 'C reserved a wish only the owner may see';
  blocked := false;
  begin
    insert into public.reservations (wish_id) values (current_setting('test.w_intimate')::uuid);
  exception when insufficient_privilege then blocked := true;
  end;
  assert blocked, 'C reserved a wish hidden from her (and could tell it was taken)';
  begin
    insert into public.reservations (wish_id) values (current_setting('test.w_book')::uuid);
  exception when unique_violation then dup := true;
  end;
  assert dup, 'two reservations on one wish';
  perform public.unreserve_wish(current_setting('test.w_book')::uuid);
  reset role;
  assert exists (select 1 from public.reservations where wish_id = current_setting('test.w_book')::uuid
                 and reserved_by = current_setting('test.b')::uuid), 'C removed B''s reservation';
  raise notice 'OK 21: only wishes you can see can be reserved, once each, and only the reserver can remove it';
end $$;
set local role authenticated;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
do $$ declare blocked boolean := false; begin
  assert (select count(*) from public.reservations_of(current_setting('test.a')::uuid)) = 0 and (select count(*) from public.my_reservations()) = 0,
    'stranger sees reservations';
  begin
    insert into public.reservations (wish_id) values (current_setting('test.w_sofa')::uuid);
  exception when insufficient_privilege then blocked := true;
  end;
  assert blocked, 'stranger reserved';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated"}', true);
do $$ declare blocked boolean := false; begin
  begin
    insert into public.reservations (wish_id, reserved_by)
    values (current_setting('test.w_sofa')::uuid, current_setting('test.c')::uuid);
  exception when insufficient_privilege then blocked := true;
  end;
  assert blocked, 'E reserved in C''s name';
  raise notice 'OK 22: a stranger neither sees nor makes reservations, and nobody reserves in someone else''s name';
end $$;

-- ---------------------------------------------------------------- photos
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
do $$ declare blocked boolean := false; n int; begin
  assert exists (select 1 from storage.objects where name = '00000000-0000-0000-0000-00000000000a/intimate.jpg'), 'B cannot open Intimate''s photo';
  assert not exists (select 1 from storage.objects where name = '00000000-0000-0000-0000-00000000000a/unused.jpg'), 'B opens an unused photo';
  begin
    insert into storage.objects (bucket_id, name) values ('wish-images', '00000000-0000-0000-0000-00000000000a/planted.jpg');
  exception when insufficient_privilege then blocked := true;
  end;
  assert blocked, 'B uploaded into A''s folder';
  delete from storage.objects where name = '00000000-0000-0000-0000-00000000000a/lamp.jpg';
  get diagnostics n = row_count;
  assert n = 0, 'B deleted A''s photo';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
do $$ begin
  assert exists (select 1 from storage.objects where name = '00000000-0000-0000-0000-00000000000a/lamp.jpg'), 'C cannot open Lamp''s photo';
  assert not exists (select 1 from storage.objects where name = '00000000-0000-0000-0000-00000000000a/intimate.jpg'), 'C opens Intimate''s photo';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
do $$ begin
  assert not exists (select 1 from storage.objects where name like '00000000-0000-0000-0000-00000000000a/%'), 'stranger sees photos';
  raise notice 'OK 23: a photo is readable by exactly those who can see its wish, and writable only in your own folder';
end $$;

-- ---------------------------------------------------------------- ending a connection
-- C ends being A's contact: All and Christmas are still shared with "all contacts", but C is not one any more.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
delete from public.connections where current_setting('test.a')::uuid in (user_a, user_b);
do $$ begin
  assert not exists (select 1 from public.wishes where owner_id = current_setting('test.a')::uuid), 'C still sees A''s wishes';
  assert not exists (select 1 from public.lists where owner_id = current_setting('test.a')::uuid), 'C still sees A''s lists';
  assert not exists (select 1 from storage.objects where name like '00000000-0000-0000-0000-00000000000a/%'), 'C still sees A''s photos';
  reset role;
  assert not exists (select 1 from public.reservations where wish_id = current_setting('test.w_lamp')::uuid), 'C''s reservation kept';
  assert not exists (select 1 from public.list_shares where person_id = current_setting('test.c')::uuid), 'C still chosen for Home decor';
  assert (select count(*) from public.reservations where reserved_by = current_setting('test.b')::uuid) = 2, 'B''s reservations lost';
  raise notice 'OK 24: ending a connection hides everything and removes reservations and choices between the two, nothing else';
end $$;

-- Even if a choice were left behind (planted here past RLS), a former contact sees nothing:
-- every way to see a wish or a list also needs the connection.
insert into public.wish_audience (wish_id, person_id) values (current_setting('test.w_intimate')::uuid, current_setting('test.c')::uuid);
insert into public.list_shares (list_id, person_id) values (current_setting('test.l_home')::uuid, current_setting('test.c')::uuid);
update public.wishes set audience = 'people' where id = current_setting('test.w_lamp')::uuid;
insert into public.wish_audience (wish_id, person_id) values (current_setting('test.w_lamp')::uuid, current_setting('test.c')::uuid);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
do $$ begin
  assert not exists (select 1 from public.wishes where owner_id = current_setting('test.a')::uuid), 'a leftover choice shows a wish';
  assert not exists (select 1 from public.lists where owner_id = current_setting('test.a')::uuid), 'a leftover share shows a list';
  raise notice 'OK 25: a leftover choice never shows anything to someone who is no longer a contact';
end $$;
reset role;

-- ---------------------------------------------------------------- shared by link
-- A makes a category "For everyone" with Sofa, Secret and Intimate, and shares it by link.
-- D is a stranger to A.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
insert into public.lists (title) values ('For everyone');
reset role;
select set_config('test.l_link', (select id::text from public.lists where title = 'For everyone'), true);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
insert into public.list_items (list_id, wish_id) values
  (current_setting('test.l_link')::uuid, current_setting('test.w_sofa')::uuid),
  (current_setting('test.l_link')::uuid, current_setting('test.w_secret')::uuid),
  (current_setting('test.l_link')::uuid, current_setting('test.w_intimate')::uuid);
update public.lists set share = 'link' where id = current_setting('test.l_link')::uuid;
do $$ begin
  assert (select count(*) from public.list_links where list_id = current_setting('test.l_link')::uuid) = 1, 'no code made';
end $$;
reset role;
select set_config('test.code_link', (select code from public.list_links where list_id = current_setting('test.l_link')::uuid), true);
set local role authenticated;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
do $$ begin
  assert (select count(*) from public.list_links) = 0, 'a contact reads the link code';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
do $$ declare msg text; begin
  assert (select count(*) from public.list_links) = 0, 'a stranger reads the link code';
  assert not exists (select 1 from public.lists where owner_id = current_setting('test.a')::uuid), 'stranger sees the list before opening the link';
  begin
    perform public.open_list_link('nope');
  exception when raise_exception then msg := sqlerrm;
  end;
  assert msg = 'link_not_found', 'unknown link: ' || coalesce(msg, 'no error');
  raise notice 'OK 26: sharing by link makes a secret code that only the owner can read';
end $$;

select public.open_list_link(current_setting('test.code_link'));
do $$ begin
  assert (select array_agg(title) from public.lists where owner_id = current_setting('test.a')::uuid) = array['For everyone'],
    'link opener sees other lists';
  assert (select array_agg(title) from public.wishes where owner_id = current_setting('test.a')::uuid) = array['Sofa'],
    'link opener sees other wishes than Sofa';
  assert (select display_name from public.profiles where id = current_setting('test.a')::uuid) = 'Anna', 'link opener cannot see the owner''s name';
  assert (select count(*) from public.list_items) = 1, 'link opener sees other list items';
  raise notice 'OK 27: whoever opens the link sees that list, its owner''s name, and only the wishes that follow their lists';
end $$;

insert into public.reservations (wish_id) values (current_setting('test.w_sofa')::uuid);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
do $$ begin
  assert (select count(*) from public.reservations_of(current_setting('test.a')::uuid)) = 0 and (select count(*) from public.my_reservations()) = 0,
    'owner sees a reservation made through a link';
  assert (select count(*) from public.list_link_access where list_id = current_setting('test.l_link')::uuid) = 1,
    'owner cannot see who opened the link';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
do $$ begin
  assert exists (select 1 from public.reservations_of(current_setting('test.a')::uuid) where wish_id = current_setting('test.w_sofa')::uuid),
    'B misses the reservation';
  raise notice 'OK 28: someone who came by link can reserve; others see it, the owner does not';
end $$;

-- A makes a new link: the old one dies, also for D.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
do $$ declare msg text; begin
  begin
    perform public.regenerate_list_link(current_setting('test.l_link')::uuid);
  exception when raise_exception then msg := sqlerrm;
  end;
  assert msg = 'not_allowed', 'B made a new link for A''s list: ' || coalesce(msg, 'no error');
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('test.code_link2', public.regenerate_list_link(current_setting('test.l_link')::uuid), true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
do $$ declare msg text; begin
  assert current_setting('test.code_link2') <> current_setting('test.code_link'), 'same code';
  assert not exists (select 1 from public.lists where owner_id = current_setting('test.a')::uuid), 'old link still works for D';
  begin
    perform public.open_list_link(current_setting('test.code_link'));
  exception when raise_exception then msg := sqlerrm;
  end;
  assert msg = 'link_not_found', 'old code: ' || coalesce(msg, 'no error');
  perform public.open_list_link(current_setting('test.code_link2'));
  assert exists (select 1 from public.lists where title = 'For everyone'), 'new code does not work';
  raise notice 'OK 29: a new link shuts out everyone who came through the old one';
end $$;

-- A stops sharing by link: code and access go.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
update public.lists set share = 'private' where id = current_setting('test.l_link')::uuid;
do $$ begin
  assert (select count(*) from public.list_links where list_id = current_setting('test.l_link')::uuid) = 0, 'code kept';
  assert (select count(*) from public.list_link_access where list_id = current_setting('test.l_link')::uuid) = 0, 'access kept';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
do $$ declare msg text; begin
  assert not exists (select 1 from public.lists where owner_id = current_setting('test.a')::uuid), 'D still sees the list';
  begin
    perform public.open_list_link(current_setting('test.code_link2'));
  exception when raise_exception then msg := sqlerrm;
  end;
  assert msg = 'link_not_found', 'link of an unshared list: ' || coalesce(msg, 'no error');
  raise notice 'OK 30: a list that stops being shared by link loses its code and everyone who opened it';
end $$;

-- ---------------------------------------------------------------- prepared: public lists and search
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
insert into public.lists (title, share) values ('Public', 'public');
insert into public.list_items (list_id, wish_id)
  select id, current_setting('test.w_book')::uuid from public.lists where title = 'Public';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
do $$ begin
  assert (select array_agg(title) from public.lists where owner_id = current_setting('test.a')::uuid) = array['Public'],
    'a former contact sees other lists than the public one';
  assert (select array_agg(title) from public.wishes where owner_id = current_setting('test.a')::uuid) = array['Book'],
    'a former contact sees other wishes than Book';
  raise notice 'OK 31: (prepared) a public list is seen by anyone signed in, and only its wishes';
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
do $$ declare bad boolean := false; begin
  begin
    update public.profiles set handle = 'Anna!' where id = current_setting('test.a')::uuid;
  exception when check_violation then bad := true;
  end;
  assert bad, 'a handle with capitals and !';
end $$;
update public.profiles set handle = 'anna.s' where id = current_setting('test.a')::uuid;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
update public.profiles set handle = 'b_o_b', discoverable = true where id = current_setting('test.b')::uuid;
do $$ declare dup boolean := false; begin
  begin
    update public.profiles set handle = 'anna.s' where id = current_setting('test.b')::uuid;
  exception when unique_violation then dup := true;
  end;
  assert dup, 'two people with one handle';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
do $$ begin
  assert not exists (select 1 from public.search_profiles('anna')), 'found someone who has not chosen to be found';
  assert (select handle from public.search_profiles('b_o')) = 'b_o_b', 'cannot find a discoverable profile';
  assert not exists (select 1 from public.search_profiles('b_')), 'search on two characters';
  assert not exists (select 1 from public.search_profiles('___')), 'wildcards in a search';
  assert not exists (select 1 from public.search_profiles('%%%')), 'wildcards in a search';
  assert not exists (select 1 from public.profiles where id = current_setting('test.b')::uuid), 'being findable opens the profile';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
do $$ begin
  assert not exists (select 1 from public.search_profiles('b_o_b')), 'search finds yourself';
  raise notice 'OK 32: (prepared) search finds only people who chose to be found, by the start of a valid, unique handle, and opens nothing else';
end $$;

-- ---------------------------------------------------------------- blocks
-- A shares by link again and becomes findable; D opens the link and sends A an invite. Then A blocks D and E.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
update public.lists set share = 'link' where id = current_setting('test.l_link')::uuid;
reset role;
select set_config('test.code_link3', (select code from public.list_links where list_id = current_setting('test.l_link')::uuid), true);
update public.profiles set discoverable = true where id = current_setting('test.a')::uuid;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
select public.open_list_link(current_setting('test.code_link3'));
insert into public.invites default values;
reset role;
select set_config('test.code_from_d', (select code from public.invites where inviter_id = current_setting('test.d')::uuid and accepted_at is null limit 1), true);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
insert into public.blocks (blocked_id) values (current_setting('test.d')::uuid), (current_setting('test.e')::uuid);
do $$ declare msg text; begin
  assert not exists (select 1 from public.preview_invite(current_setting('test.code_from_d'))), 'preview across a block';
  begin
    perform public.accept_invite(current_setting('test.code_from_d'));
  exception when raise_exception then msg := sqlerrm;
  end;
  assert msg = 'invite_not_found', 'invite across a block: ' || coalesce(msg, 'no error');
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
do $$ declare msg text; begin
  assert not exists (select 1 from public.lists where owner_id = current_setting('test.a')::uuid), 'a blocked person sees a list';
  assert not exists (select 1 from public.wishes where owner_id = current_setting('test.a')::uuid), 'a blocked person sees a wish';
  assert not exists (select 1 from public.profiles where id = current_setting('test.a')::uuid), 'a blocked person sees the profile';
  assert not exists (select 1 from public.search_profiles('anna')), 'a blocked person finds the profile';
  assert not exists (select 1 from public.blocks), 'the blocked person sees the block';
  begin
    perform public.open_list_link(current_setting('test.code_link3'));
  exception when raise_exception then msg := sqlerrm;
  end;
  assert msg = 'link_not_found', 'link across a block: ' || coalesce(msg, 'no error');
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated"}', true);
do $$ begin
  assert not exists (select 1 from public.connections where current_setting('test.a')::uuid in (user_a, user_b)), 'block kept the contact';
  assert not exists (select 1 from public.wishes where owner_id = current_setting('test.a')::uuid), 'a blocked former contact sees a wish';
end $$;
reset role;
do $$ begin
  assert not exists (select 1 from public.reservations where reserved_by = current_setting('test.d')::uuid), 'a blocked person''s reservation kept';
  assert not exists (select 1 from public.list_link_access where user_id = current_setting('test.d')::uuid), 'a blocked person''s link access kept';
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
delete from public.blocks where blocked_id = current_setting('test.e')::uuid;
reset role;
do $$ begin
  assert not exists (select 1 from public.connections where current_setting('test.a')::uuid in (user_a, user_b)
                       and current_setting('test.e')::uuid in (user_a, user_b)), 'lifting a block brought the contact back';
  raise notice 'OK 33: a block hides two people from each other in every way, ends what was between them, and lifting it brings nothing back';
end $$;

-- ---------------------------------------------------------------- deleting an account
-- Deleting A's Auth user (what the delete-account Edge Function does) removes all of A's data.
reset role;
delete from auth.users where id = current_setting('test.a')::uuid;
do $$ begin
  assert not exists (select 1 from public.profiles where id = current_setting('test.a')::uuid), 'profile kept';
  assert not exists (select 1 from public.lists where owner_id = current_setting('test.a')::uuid), 'lists kept (main list included)';
  assert not exists (select 1 from public.wishes where owner_id = current_setting('test.a')::uuid), 'wishes kept';
  assert not exists (select 1 from public.connections where current_setting('test.a')::uuid in (user_a, user_b)), 'connections kept';
  assert not exists (select 1 from public.invites where inviter_id = current_setting('test.a')::uuid), 'invites kept';
  assert not exists (select 1 from public.reservations where wish_id = current_setting('test.w_book')::uuid), 'reservation kept';
  assert exists (select 1 from public.wishes where title = 'Bo''s wish'), 'B''s wish removed';
  assert exists (select 1 from public.lists where owner_id = current_setting('test.b')::uuid and is_main), 'B''s main list removed';
  raise notice 'OK 34: deleting an account removes all of the person''s data, the main list included, and nobody else''s';
end $$;

-- ---------------------------------------------------------------- removed contacts and names
-- A is gone. B and C become contacts, each with a list shared by link that the other opens,
-- and D, a stranger to B, opens B's. Then C ends the contact.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
insert into public.invites default values;
update public.lists set share = 'link' where title = 'Bo''s list';
insert into public.list_items (list_id, wish_id)
  values (current_setting('test.l_bo')::uuid, current_setting('test.w_bo')::uuid);
reset role;
select set_config('test.code_bc', (select code from public.invites where inviter_id = current_setting('test.b')::uuid), true),
       set_config('test.code_bo', (select code from public.list_links where list_id = current_setting('test.l_bo')::uuid), true);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select public.accept_invite(current_setting('test.code_bc'));
insert into public.lists (title, share) values ('Cleo''s list', 'link');
reset role;
select set_config('test.l_cleo', (select id::text from public.lists where title = 'Cleo''s list'), true);
select set_config('test.code_cleo', (select code from public.list_links where list_id = current_setting('test.l_cleo')::uuid), true);
set local role authenticated;
select public.open_list_link(current_setting('test.code_bo'));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select public.open_list_link(current_setting('test.code_cleo'));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
select public.open_list_link(current_setting('test.code_bo'));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
insert into public.wish_audience (wish_id, person_id)
  values (current_setting('test.w_bo')::uuid, current_setting('test.c')::uuid);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
delete from public.connections where current_setting('test.b')::uuid in (user_a, user_b);
do $$ begin
  assert not exists (select 1 from public.lists where owner_id = current_setting('test.b')::uuid),
    'a removed contact still sees a list opened by link';
  assert not exists (select 1 from public.wishes where owner_id = current_setting('test.b')::uuid),
    'a removed contact still sees a wish through a link';
  reset role;
  assert not exists (select 1 from public.list_link_access
                     where list_id = current_setting('test.l_cleo')::uuid and user_id = current_setting('test.b')::uuid),
    'the one who was removed from keeps link access the other way';
  assert not exists (select 1 from public.wish_audience where person_id = current_setting('test.c')::uuid
                     and wish_id = current_setting('test.w_bo')::uuid),
    'a removed contact is still chosen for a wish';
  assert exists (select 1 from public.list_link_access
                 where list_id = current_setting('test.l_bo')::uuid and user_id = current_setting('test.d')::uuid),
    'someone else''s link access went with the contact';
  set local role authenticated;
  perform public.open_list_link(current_setting('test.code_bo'));
  assert exists (select 1 from public.lists where id = current_setting('test.l_bo')::uuid),
    'the link stopped working for the removed contact';
  raise notice 'OK 35: ending a contact ends link access both ways, and the link still works for whoever has it';
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
insert into public.lists (title, share) values ('Bo''s other list', 'link');
reset role;
select set_config('test.code_other', (select k.code from public.list_links k join public.lists l on l.id = k.list_id
                                      where l.title = 'Bo''s other list'), true);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated"}', true);
select public.open_list_link(current_setting('test.code_other'));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
do $$ begin
  assert (select array_agg(display_name order by display_name)
          from public.list_openers(current_setting('test.l_bo')::uuid)) = array['Cleo', 'Dan'],
    'the owner does not get the names of those who opened the link';
  assert pg_get_function_result('public.list_openers(uuid)'::regprocedure)
         = 'TABLE(user_id uuid, display_name text)', 'list_openers gives out more than a name';
  assert not exists (select 1 from public.profiles where id = current_setting('test.d')::uuid),
    'naming an opener opened their profile';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
do $$ begin
  assert not exists (select 1 from public.list_openers(current_setting('test.l_bo')::uuid)),
    'someone who opened the link reads who else did';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated"}', true);
do $$ begin
  assert not exists (select 1 from public.list_openers(current_setting('test.l_bo')::uuid)),
    'a stranger reads who opened a link';
  raise notice 'OK 36: the owner of a list, and nobody else, reads the names of those who opened its link';
end $$;

-- B blocks D (who opened the link) and E.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
insert into public.blocks (blocked_id) values (current_setting('test.d')::uuid), (current_setting('test.e')::uuid);
reset role;
-- A row left behind (planted past RLS) still names nobody across a block.
insert into public.list_link_access (list_id, user_id)
  values (current_setting('test.l_bo')::uuid, current_setting('test.d')::uuid);
set local role authenticated;
do $$ begin
  assert (select array_agg(display_name) from public.list_openers(current_setting('test.l_bo')::uuid)) = array['Cleo'],
    'a blocked person is named under a list';
  assert (select array_agg(display_name order by display_name) from public.blocked_people()) = array['', 'Dan'],
    'the blocker does not get the names of those they blocked';
  assert pg_get_function_result('public.blocked_people()'::regprocedure)
         = 'TABLE(user_id uuid, display_name text)', 'blocked_people gives out more than a name';
  assert not exists (select 1 from public.profiles where id = current_setting('test.d')::uuid),
    'naming a blocked person opened their profile';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
do $$ begin
  assert not exists (select 1 from public.blocked_people()), 'the blocked person reads the block';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
do $$ begin
  assert not exists (select 1 from public.blocked_people()), 'someone else reads a block';
  raise notice 'OK 37: a person reads the names of those they have blocked, and nobody else does';
end $$;

-- The trigger that stands between "I'll buy it" and a block must not tell a blocked person
-- anything: every refusal reads the same.
do $$
declare
  as_stranger text;
  as_blocked text;
  as_unknown text;
begin
  -- C does not see Bo's wish as a stranger would not: her link access goes first.
  delete from public.list_link_access where user_id = current_setting('test.c')::uuid;
  begin
    insert into public.reservations (wish_id) values (current_setting('test.w_bo')::uuid);
  exception when insufficient_privilege then as_stranger := sqlerrm;
  end;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
  begin
    insert into public.reservations (wish_id) values (current_setting('test.w_bo')::uuid);
  exception when insufficient_privilege then as_blocked := sqlerrm;
  end;
  -- A wish that does not exist is refused by the policy itself, not by the trigger.
  begin
    insert into public.reservations (wish_id) values (gen_random_uuid());
  exception when insufficient_privilege then as_unknown := sqlerrm;
  end;
  assert as_unknown is not null and as_stranger = as_unknown and as_blocked = as_unknown,
    'a hidden wish answers differently from one that does not exist: ' || coalesce(as_blocked, 'no error')
    || ' / ' || coalesce(as_stranger, 'no error') || ' / ' || coalesce(as_unknown, 'no error');
  raise notice 'OK 38: a refused reservation reads the same across a block, for a hidden wish and for no wish at all';
end $$;

reset role;
do $$ declare f text; begin
  foreach f in array array['public.lock_pair(uuid, uuid)', 'public.blocks_lock()', 'public.reservations_guard()'] loop
    assert not has_function_privilege('anon', f, 'execute'), 'anon can run ' || f;
    assert not has_function_privilege('authenticated', f, 'execute'), 'a client can run ' || f;
  end loop;
  foreach f in array array['public.list_openers(uuid)', 'public.blocked_people()'] loop
    assert not has_function_privilege('anon', f, 'execute'), 'anon can run ' || f;
    assert has_function_privilege('authenticated', f, 'execute'), 'the app cannot run ' || f;
  end loop;
  assert not exists (
    select 1 from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prosecdef
      and not coalesce(array_to_string(p.proconfig, ',') like '%search_path=%', false)
  ), 'a security definer function without a fixed search_path';
  raise notice 'OK 39: the new internal functions cannot be run by clients, and anon can run none of the new ones';
end $$;

-- A code left on a list that is not shared by link (planted past RLS) opens nothing.
insert into public.list_links (list_id, code)
  select id, 'left-behind' from public.lists where owner_id = current_setting('test.b')::uuid and is_main;
set local role authenticated;
select set_config('request.jwt.claims', '', true);
do $$ declare accept text; open text; begin
  begin
    perform public.accept_invite('nope');
  exception when raise_exception then accept := sqlerrm;
  end;
  begin
    perform public.open_list_link('nope');
  exception when raise_exception then open := sqlerrm;
  end;
  assert accept = 'not_signed_in' and open = 'not_signed_in',
    'no one signed in: ' || coalesce(accept, 'no error') || ' / ' || coalesce(open, 'no error');
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
do $$ declare msg text; begin
  begin
    perform public.open_list_link('left-behind');
  exception when raise_exception then msg := sqlerrm;
  end;
  assert msg = 'link_not_found', 'a code left behind opens a private list: ' || coalesce(msg, 'no error');
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
do $$ begin
  perform public.open_list_link(current_setting('test.code_bo'));
  assert not exists (select 1 from public.list_link_access where user_id = current_setting('test.b')::uuid
                     and list_id = current_setting('test.l_bo')::uuid),
    'opening one''s own link is recorded';
end $$;
-- The trigger is for the person signed in: a row written past the API, as a restore is, goes in.
reset role;
select set_config('request.jwt.claims', '', true);
insert into public.reservations (wish_id, reserved_by)
  values (current_setting('test.w_bo')::uuid, current_setting('test.c')::uuid);
do $$ begin
  raise notice 'OK 40: signed out, a left-behind code and one''s own link get nothing, and rows written past the API are taken';
end $$;

-- The guards on the chosen people refuse in the policy's own words. F chooses G, a contact,
-- and is refused alike for H, who is none, for one who blocked F, and on a list or wish that is
-- not F's, which the policy itself refuses.
reset role;
insert into auth.users (id) values
  ('00000000-0000-0000-0000-000000000f01'), ('00000000-0000-0000-0000-000000000f02'),
  ('00000000-0000-0000-0000-000000000f03'), ('00000000-0000-0000-0000-000000000f04');
insert into public.connections (user_a, user_b)
  values ('00000000-0000-0000-0000-000000000f01', '00000000-0000-0000-0000-000000000f02');
insert into public.blocks (blocker_id, blocked_id)
  values ('00000000-0000-0000-0000-000000000f04', '00000000-0000-0000-0000-000000000f01');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000f01","role":"authenticated"}', true);
insert into public.wishes (title) values ('Kite');
do $$
declare
  target record;
  person uuid;
  msg text;
  msgs text[];
begin
  for target in
    select 'list_shares' as tbl, 'list_id' as col,
      (select id from public.lists where owner_id = auth.uid() and is_main) as own,
      current_setting('test.l_bo')::uuid as others
    union all
    select 'wish_audience', 'wish_id', (select id from public.wishes where owner_id = auth.uid()),
      current_setting('test.w_bo')::uuid
  loop
    execute format('insert into public.%I (%I, person_id) values ($1, $2)', target.tbl, target.col)
      using target.own, '00000000-0000-0000-0000-000000000f02'::uuid;
    msgs := '{}';
    foreach person in array array[
      '00000000-0000-0000-0000-000000000f03', '00000000-0000-0000-0000-000000000f04',
      '00000000-0000-0000-0000-000000000f01', gen_random_uuid()]::uuid[] loop
      msg := 'no error';
      begin
        execute format('insert into public.%I (%I, person_id) values ($1, $2)', target.tbl, target.col)
          using target.own, person;
      exception when insufficient_privilege then msg := sqlerrm;
      end;
      msgs := msgs || msg;
    end loop;
    msg := 'no error';
    begin
      execute format('insert into public.%I (%I, person_id) values ($1, $2)', target.tbl, target.col)
        using target.others, '00000000-0000-0000-0000-000000000f02'::uuid;
    exception when insufficient_privilege then msg := sqlerrm;
    end;
    assert msg like 'new row violates row-level security%' and msgs = array_fill(msg, array[4]),
      target.tbl || ' refuses differently: ' || msg || ' / ' || array_to_string(msgs, ' / ');
  end loop;
  raise notice 'OK 41: choosing someone who is not a contact reads like choosing on another''s list or wish';
end $$;

reset role;
do $$ declare f text; begin
  foreach f in array array['public.hold_contact(uuid, uuid)', 'public.list_shares_guard()',
                           'public.wish_audience_guard()'] loop
    assert not has_function_privilege('anon', f, 'execute'), 'anon can run ' || f;
    assert not has_function_privilege('authenticated', f, 'execute'), 'a client can run ' || f;
  end loop;
  raise notice 'OK 42: the functions that hold a contact cannot be run by clients';
end $$;
-- Like reservations, a choice written past the API goes in.
select set_config('request.jwt.claims', '', true);
insert into public.list_shares (list_id, person_id)
  select id, '00000000-0000-0000-0000-000000000f03' from public.lists
  where owner_id = '00000000-0000-0000-0000-000000000f01' and is_main;
do $$ begin
  raise notice 'OK 43: a choice written past the API, as a restore is, is taken';
end $$;

-- A table a reservation reaches, and lists, are granted column by column. A new column needs its own grant.
do $$
declare
  t record;
  missing text;
begin
  for t in
    select c.confrelid::regclass as tbl from pg_constraint c
    where c.conrelid = 'public.reservations'::regclass and c.contype = 'f'
    union select 'public.connections'::regclass
    union select 'public.lists'::regclass
  loop
    assert not has_table_privilege('authenticated', t.tbl, 'select'),
      format('the whole of %s is granted to authenticated: grant select on named columns instead', t.tbl);
    select string_agg(a.attname, ', ') into missing
    from pg_attribute a
    where a.attrelid = t.tbl and a.attnum > 0 and not a.attisdropped
      and not has_column_privilege('authenticated', t.tbl, a.attnum, 'select');
    assert missing is null,
      format('authenticated cannot read %s of %s: grant select on each new column in its migration', missing, t.tbl);
  end loop;
  raise notice 'OK 44: the tables a reservation reaches, and lists, are read column by column, and no column is forgotten';
end $$;

-- Who is signed in selects the columns of a row, and none of its system columns. The owner here is F.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000f01","role":"authenticated"}', true);
do $$
declare
  tbl text;
  col text;
begin
  foreach tbl in array array['wishes', 'profiles', 'connections', 'lists'] loop
    foreach col in array array['xmin', 'xmax', 'cmin', 'cmax', 'ctid', 'tableoid'] loop
      begin
        execute format('select %I from public.%I', col, tbl);
        raise exception 'the owner reads %.%', tbl, col;
      exception when insufficient_privilege then null;
      end;
      begin
        execute format('select 1 from public.%I where %I::text = %L', tbl, col, '0');
        raise exception 'the owner filters on %.%', tbl, col;
      exception when insufficient_privilege then null;
      end;
    end loop;
  end loop;
  begin
    execute 'update public.wishes set note = ''x'' returning xmax';
    raise exception 'an update answers with a system column';
  exception when insufficient_privilege then null;
  end;
end $$;
-- What the app does still works: every column, and an update or delete that answers with the row.
do $$ begin
  perform * from public.profiles;
  perform * from public.connections;
  perform * from public.wishes;
  perform * from public.lists;
  insert into public.lists (title) values ('Summer');
  update public.wishes set note = 'For the beach' where title = 'Kite';
  insert into public.wishes (title) values ('Ball');
end $$;
with changed as (update public.wishes set note = 'Red' where title = 'Ball' returning *)
select count(*) from changed;
with gone as (delete from public.wishes where title = 'Ball' returning *)
select count(*) from gone;
with changed as (update public.lists set title = 'Winter' where title = 'Summer' returning *)
select count(*) from changed;
with gone as (delete from public.lists where title = 'Winter' returning *)
select count(*) from gone;
with ended as (delete from public.connections returning *)
select count(*) from ended;
do $$ begin
  assert not exists (select 1 from public.wishes where title = 'Ball')
    and not exists (select 1 from public.lists where title in ('Summer', 'Winter'))
    and not exists (select 1 from public.connections), 'a delete did not go through';
  raise notice 'OK 45: signed in, the columns of a row are read and no system column, and reading, changing and deleting still work';
end $$;

-- ---------------------------------------------------------------- reservations through functions
-- O owns, R reserves, V is one more contact and S a stranger. "All" is shared with contacts.
reset role;
select set_config('request.jwt.claims', '', true);
insert into auth.users (id) values
  ('00000000-0000-0000-0000-000000000e01'), ('00000000-0000-0000-0000-000000000e02'),
  ('00000000-0000-0000-0000-000000000e03'), ('00000000-0000-0000-0000-000000000e04');
insert into public.connections (user_a, user_b) values
  ('00000000-0000-0000-0000-000000000e01', '00000000-0000-0000-0000-000000000e02'),
  ('00000000-0000-0000-0000-000000000e01', '00000000-0000-0000-0000-000000000e03');
update public.lists set share = 'contacts'
  where owner_id = '00000000-0000-0000-0000-000000000e01' and is_main;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000e01","role":"authenticated"}', true);
insert into public.wishes (title) values ('Tent'), ('Map');
reset role;
select set_config('test.w_tent', (select id::text from public.wishes where title = 'Tent'), true),
       set_config('test.w_map', (select id::text from public.wishes where title = 'Map'), true);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000e02","role":"authenticated"}', true);
-- As the API sends "I'll buy it": nothing of the row is asked back.
with sent as (
  insert into public.reservations (wish_id) values (current_setting('test.w_tent')::uuid) returning 1
)
select count(*) from sent;

-- Nobody reads or removes a row of the table itself, the one who reserved included.
do $$
declare
  who text;
  sql text;
begin
  foreach who in array array['e01', 'e02', 'e03', 'e04'] loop
    perform set_config('request.jwt.claims',
      format('{"sub":"00000000-0000-0000-0000-000000000%s","role":"authenticated"}', who), true);
    foreach sql in array array[
      'select * from public.reservations', 'select count(*) from public.reservations',
      'select 1 from public.reservations where wish_id is not null',
      'delete from public.reservations',
      'insert into public.reservations (wish_id) values (current_setting(''test.w_map'')::uuid) returning *',
      'insert into public.reservations (wish_id) values (current_setting(''test.w_map'')::uuid) on conflict (wish_id) do nothing'] loop
      begin
        execute sql;
        raise exception '% got through for %', sql, who;
      exception when insufficient_privilege then null;
      end;
    end loop;
  end loop;
  assert not has_any_column_privilege('authenticated', 'public.reservations', 'select')
    and not has_table_privilege('authenticated', 'public.reservations', 'delete')
    and not has_table_privilege('authenticated', 'public.reservations', 'update'),
    'the table is granted to authenticated';
  raise notice 'OK 46: reservations are not read or removed from the table, only added';
end $$;

reset role;
do $$ declare f text; p record; begin
  foreach f in array array['public.reservations_of(uuid)', 'public.my_reservations()', 'public.unreserve_wish(uuid)'] loop
    assert not has_function_privilege('anon', f, 'execute'), 'anon can run ' || f;
    assert has_function_privilege('authenticated', f, 'execute'), 'the app cannot run ' || f;
    select prosecdef, proconfig into p from pg_proc where oid = f::regprocedure;
    assert p.prosecdef and array_to_string(p.proconfig, ',') like '%search_path=%',
      f || ' does not run as definer with a fixed search_path';
  end loop;
  assert pg_get_function_result('public.reservations_of(uuid)'::regprocedure)
         = 'TABLE(wish_id uuid, reserved_by uuid, created_at timestamp with time zone)'
     and pg_get_function_result('public.my_reservations()'::regprocedure)
         = 'TABLE(wish_id uuid, reserved_by uuid, created_at timestamp with time zone)',
    'the functions give out other than the columns of a reservation';
  raise notice 'OK 47: the three functions are for signed-in people only, and give a reservation''s columns';
end $$;

-- Each reservation gets a time of its own, so that one given out for another shows.
update public.reservations set created_at = timestamptz '2021-01-01'
  + (('x' || left(md5(wish_id::text), 6))::bit(24)::int) * interval '1 second';
-- Each person, asking about every owner there is, gets what the policy on the table allows them.
-- That policy is the guide: it is read here past the grants, as whoever it would apply to.
create temp table t_policy_says on commit drop as
  select u.id as person, w.owner_id, r.wish_id, r.reserved_by, r.created_at from auth.users u, public.reservations r
  join public.wishes w on w.id = r.wish_id where false;
grant select on t_policy_says to authenticated;
create temp table t_people on commit drop as select id from auth.users;
grant select on t_people to authenticated;
do $$
declare
  u record;
  expression text;
begin
  select pg_get_expr(polqual, polrelid) into expression from pg_policy
  where polrelid = 'public.reservations'::regclass and polname = 'reservations_select';
  for u in select id from t_people loop
    perform set_config('request.jwt.claims', json_build_object('sub', u.id)::text, true);
    execute format('insert into t_policy_says select $1, w.owner_id, reservations.wish_id,
                      reservations.reserved_by, reservations.created_at
                    from public.reservations join public.wishes w on w.id = reservations.wish_id
                    where %s', expression) using u.id;
  end loop;
end $$;
set local role authenticated;
do $$
declare
  u record;
  o record;
  wrong int;
  compared int := 0;
begin
  for u in select id from t_people loop
    perform set_config('request.jwt.claims', json_build_object('sub', u.id)::text, true);
    for o in select id from t_people loop
      select count(*) into wrong from (
        (select * from public.reservations_of(o.id)
         except select wish_id, reserved_by, created_at from t_policy_says where person = u.id and owner_id = o.id)
        union all
        (select wish_id, reserved_by, created_at from t_policy_says where person = u.id and owner_id = o.id
         except select * from public.reservations_of(o.id))) d;
      assert wrong = 0, format('%s is answered differently about %s than the policy allows', u.id, o.id);
      compared := compared + (select count(*) from public.reservations_of(o.id));
    end loop;
    -- Their own, which the policy always allows.
    select count(*) into wrong from (
      (select * from public.my_reservations()
       except select wish_id, reserved_by, created_at from t_policy_says where person = u.id and reserved_by = u.id)
      union all
      (select wish_id, reserved_by, created_at from t_policy_says where person = u.id and reserved_by = u.id
       except select * from public.my_reservations())) d;
    assert wrong = 0, format('%s is given other reservations as their own than they made', u.id);
  end loop;
  assert compared > 0, 'nothing was compared';
  raise notice 'OK 48: each person is answered what the policy on the table allows, every column of it';
end $$;

-- The owner, a stranger and no one signed in get nothing, taken or not.
do $$
declare
  who text;
  tent uuid := current_setting('test.w_tent')::uuid;
  map uuid := current_setting('test.w_map')::uuid;
begin
  foreach who in array array[
    '{"sub":"00000000-0000-0000-0000-000000000e01"}', '{"sub":"00000000-0000-0000-0000-000000000e04"}', ''] loop
    perform set_config('request.jwt.claims', who, true);
    assert not exists (select 1 from public.reservations_of('00000000-0000-0000-0000-000000000e01'))
      and not exists (select 1 from public.my_reservations()), 'a reservation is given to ' || who;
    -- "Undo" answers nothing, and no error, for a taken wish, a free one and no wish at all.
    perform public.unreserve_wish(tent);
    perform public.unreserve_wish(map);
    perform public.unreserve_wish(gen_random_uuid());
  end loop;
  reset role;
  assert exists (select 1 from public.reservations where wish_id = tent), 'a reservation was removed by another';
  set local role authenticated;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000e03"}', true);
  assert (select array_agg(wish_id) from public.reservations_of('00000000-0000-0000-0000-000000000e01')) = array[tent],
    'another contact does not see that it is taken';
  assert not exists (select 1 from public.my_reservations()), 'another contact has it as their own';
  raise notice 'OK 49: the owner, a stranger and no one signed in get no reservation and can undo none';
end $$;

reset role;
select set_config('test.tent_row', (select (wish_id, reserved_by, created_at)::text from public.reservations
                                    where wish_id = current_setting('test.w_tent')::uuid), true);
set local role authenticated;
-- The owner takes the share back. Who reserved still sees it and can undo it; nobody else does.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000e01"}', true);
update public.lists set share = 'private' where owner_id = '00000000-0000-0000-0000-000000000e01' and is_main;
do $$
declare
  tent uuid := current_setting('test.w_tent')::uuid;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000e03"}', true);
  assert not exists (select 1 from public.reservations_of('00000000-0000-0000-0000-000000000e01')),
    'a reservation on an unshared wish is given to a contact';
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000e02"}', true);
  assert (select array_agg((wish_id, reserved_by, created_at)::text)
          from public.reservations_of('00000000-0000-0000-0000-000000000e01'))
         = array[current_setting('test.tent_row')]
    and (select array_agg((wish_id, reserved_by, created_at)::text) from public.my_reservations())
         = array[current_setting('test.tent_row')],
    'who reserved no longer sees their own, as it is';
  perform public.unreserve_wish(tent);
  assert not exists (select 1 from public.my_reservations()), 'still there after "Undo"';
  reset role;
  assert not exists (select 1 from public.reservations where wish_id = tent), '"Undo" removed nothing';
  raise notice 'OK 50: who reserved sees and undoes their own also when the wish is no longer shared with them';
end $$;

-- "Undo" takes the one wish named. e02 has two of the owner's wishes reserved and e03 a third.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000e01"}', true);
update public.lists set share = 'contacts' where owner_id = '00000000-0000-0000-0000-000000000e01' and is_main;
insert into public.wishes (title) values ('Rope');
reset role;
select set_config('test.w_rope', (select id::text from public.wishes where title = 'Rope'), true);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000e02"}', true);
insert into public.reservations (wish_id) values (current_setting('test.w_tent')::uuid),
                                                 (current_setting('test.w_map')::uuid);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000e03"}', true);
insert into public.reservations (wish_id) values (current_setting('test.w_rope')::uuid);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000e02"}', true);
select public.unreserve_wish(current_setting('test.w_tent')::uuid);
do $$ begin
  assert (select array_agg(wish_id) from public.my_reservations()) = array[current_setting('test.w_map')::uuid],
    '"Undo" took more, or less, than the wish named';
  assert exists (select 1 from public.reservations_of('00000000-0000-0000-0000-000000000e01')
                 where wish_id = current_setting('test.w_rope')::uuid),
    '"Undo" took another person''s reservation';
  raise notice 'OK 51: "Undo" removes the caller''s reservation on the wish named, and no other';
end $$;

-- A call does as much for a taken wish as for a free one. e02 has Map and e03 has Rope; Tent is
-- free. Measured as what each call touches of reservations: its blocks, and the rows read.
reset role;
select set_config('test.touched', $q$
  select (select coalesce(sum(pg_stat_get_xact_blocks_fetched(o)), 0) from (
            select 'public.reservations'::regclass::oid o
            union all select indexrelid from pg_index where indrelid = 'public.reservations'::regclass) x)
       + (select coalesce(sum(coalesce(seq_tup_read, 0) + coalesce(idx_tup_fetch, 0)), 0)
          from pg_stat_xact_user_tables where relid = 'public.reservations'::regclass)
$q$, true);
-- By key, as in a table too large to be read whole.
set local enable_seqscan = off;
set local role authenticated;
do $$
declare
  who text;
  sql text;
  wish uuid;
  before numeric;
  after numeric;
  did numeric[];
begin
  foreach who in array array['e01', 'e03', 'e04'] loop
    perform set_config('request.jwt.claims',
      format('{"sub":"00000000-0000-0000-0000-000000000%s"}', who), true);
    did := '{}';
    -- The first round only warms the caches.
    foreach wish in array array[current_setting('test.w_map'), current_setting('test.w_tent'),
                                current_setting('test.w_map'), current_setting('test.w_tent')]::uuid[] loop
      execute current_setting('test.touched') into before;
      perform public.unreserve_wish(wish);
      execute current_setting('test.touched') into after;
      did := did || (after - before);
    end loop;
    assert did[3] = did[4], format('"Undo" does %s for a taken wish and %s for a free one, for %s', did[3], did[4], who);
  end loop;

  -- Asking about yourself or about nobody, and trying to reserve your own wish, never gets as
  -- far as the table.
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000e01"}', true);
  execute current_setting('test.touched') into before;
  perform * from public.reservations_of('00000000-0000-0000-0000-000000000e01');
  perform * from public.reservations_of(null);
  foreach wish in array array[current_setting('test.w_map'), current_setting('test.w_tent')]::uuid[] loop
    foreach sql in array array['insert into public.reservations (wish_id) values ($1)',
                               'insert into public.reservations (wish_id) values ($1) on conflict do nothing'] loop
      begin
        execute sql using wish;
        raise exception 'the owner reserved their own wish';
      exception when insufficient_privilege then null;
      end;
    end loop;
  end loop;
  execute current_setting('test.touched') into after;
  assert after = before, format('the owner''s calls touch reservations: %s', after - before);

  -- A stranger sees none of the wishes, so no reservation on them is read.
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000e04"}', true);
  execute $q$ select coalesce(sum(coalesce(seq_tup_read, 0) + coalesce(idx_tup_fetch, 0)), 0)
              from pg_stat_xact_user_tables where relid = 'public.reservations'::regclass $q$ into before;
  perform * from public.reservations_of('00000000-0000-0000-0000-000000000e01');
  execute $q$ select coalesce(sum(coalesce(seq_tup_read, 0) + coalesce(idx_tup_fetch, 0)), 0)
              from pg_stat_xact_user_tables where relid = 'public.reservations'::regclass $q$ into after;
  assert after = before, format('%s reservations are read for someone who sees none of the wishes', after - before);
  raise notice 'OK 52: a call does as much for a taken wish as for a free one';
end $$;
reset enable_seqscan;

rollback;
