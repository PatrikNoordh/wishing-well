#!/usr/bin/env bash
# Two sessions at once: what rls_test.sql cannot show in its one transaction. In each case the
# first session does its action and stays open, the second does its own, and the first commits
# only once the second has either finished or is waiting for a lock, so nothing hangs on timing.
# Each pair of actions is tried in both orders.
#
# Runs against a throwaway database that already has local_stub.sql and the migrations, and
# commits what it writes: run_local.sh and the CI rls job do that. Never point it at a
# database with anyone in it (it refuses one).
#
# Usage: bash supabase/tests/race_test.sh   (uses the usual PG* environment variables)
set -euo pipefail

A=00000000-0000-0000-0000-00000000000a # Anna, the owner
D=00000000-0000-0000-0000-00000000000d # Dan, who opens, accepts, reserves and is chosen
E=00000000-0000-0000-0000-00000000000e # Eva, one more person

q() { psql -qAtX -v ON_ERROR_STOP=1 -c "$1"; }

[ "$(q 'select count(*) from auth.users')" = 0 ] || {
  echo "race_test.sh needs an empty throwaway database" >&2
  exit 1
}

tmp=$(mktemp -d "${TMPDIR:-/tmp}/wish-race.XXXXXX")
first_pid=""
second_pid=""
cleanup() {
  exec 3>&-
  [ -z "$first_pid" ] || kill "$first_pid" 2>/dev/null || true
  [ -z "$second_pid" ] || kill "$second_pid" 2>/dev/null || true
  rm -r "$tmp"
}
trap cleanup EXIT

# The statements that make a session a signed-in person.
as() { echo "set role authenticated; set request.jwt.claims = '{\"sub\":\"$1\"}';"; }
do_as() { q "$(as "$1") $2"; }

# Waits until the query answers t, for at most ten seconds.
wait_for() {
  local i
  for i in $(seq 1 200); do
    [ "$(q "$1")" = t ] && return 0
    sleep 0.05
  done
  echo "timed out waiting for: $1" >&2
  return 1
}

# race <first person> <first sql> <second person> <second sql> [<first person's sql before commit>]
# Leaves what the second session printed in $second_out.
race() {
  local fifo="$tmp/first.sql"
  rm -f "$fifo"
  mkfifo "$fifo"
  PGAPPNAME=race_first psql -qAtX -v ON_ERROR_STOP=1 <"$fifo" >"$tmp/first.out" 2>&1 &
  first_pid=$!
  exec 3>"$fifo"
  echo "$(as "$1") set statement_timeout = '20s'; begin; $2; select 'first_has_acted';" >&3
  wait_for "select exists (select 1 from pg_stat_activity where application_name = 'race_first'
              and state = 'idle in transaction' and query like '%first_has_acted%')" ||
    { cat "$tmp/first.out" >&2; return 1; }

  PGAPPNAME=race_second psql -qAtX -v ON_ERROR_STOP=1 \
    -c "$(as "$3") set statement_timeout = '20s'; $4" >"$tmp/second.out" 2>&1 &
  second_pid=$!
  local i waiting=f
  for i in $(seq 1 200); do
    kill -0 "$second_pid" 2>/dev/null || break
    waiting=$(q "select exists (select 1 from pg_stat_activity
                   where application_name = 'race_second' and wait_event_type = 'Lock')")
    [ "$waiting" = t ] && break
    sleep 0.05
  done

  echo "${5:-} ${5:+;} commit;" >&3
  exec 3>&-
  wait "$first_pid" || { echo "the first session failed:" >&2; cat "$tmp/first.out" >&2; return 1; }
  first_pid=""
  wait "$second_pid" || true
  second_pid=""
  second_out=$(cat "$tmp/second.out")
}

failures=0
ok() { echo "OK race $1"; }
fail() {
  echo "FAIL race $1"
  failures=$((failures + 1))
}
# expect <name> <what must be true afterwards> [<error the second session must get>]
expect() {
  if [ "$(q "select $2")" != t ]; then
    fail "$1"
  elif [ -n "${3:-}" ] && ! grep -q "$3" <<<"$second_out"; then
    fail "$1 (expected '$3', got: ${second_out:-no error})"
  elif [ -z "${3:-}" ] && grep -q ERROR <<<"$second_out"; then
    fail "$1 (the second session failed: $second_out)"
  else
    ok "$1"
  fi
}

# Anna, and Dan with nothing between them. Anna has a category shared by link with a lamp in it.
reset_world() {
  q "delete from auth.users"
  q "insert into auth.users (id, raw_user_meta_data) values
       ('$A', '{\"display_name\":\"Anna\"}'), ('$D', '{\"display_name\":\"Dan\"}')"
  do_as $A "insert into public.lists (title, share) values ('Christmas', 'link');
            insert into public.wishes (title) values ('Lamp');
            insert into public.list_items (list_id, wish_id)
              select l.id, w.id from public.lists l, public.wishes w where l.title = 'Christmas'"
  list=$(q "select id from public.lists where title = 'Christmas'")
  code=$(q "select code from public.list_links")
  wish=$(q "select id from public.wishes")
}

open_link() { echo "select public.open_list_link('$code')"; }
new_link() { echo "select public.regenerate_list_link('$list')"; }
stop_link="update public.lists set share = 'private' where not is_main"
block_dan="insert into public.blocks (blocked_id) values ('$D')"
block_anna="insert into public.blocks (blocked_id) values ('$A')"
no_access="not exists (select 1 from public.list_link_access where user_id = '$D')"
no_contact="not exists (select 1 from public.connections)"
no_reservation="not exists (select 1 from public.reservations)"

# ------------------------------------------------------------------ a link against a new link
reset_world
race $D "$(open_link)" $A "$(new_link)"
expect "1: opened while a new link is made: no access afterwards" "$no_access"

reset_world
race $A "$(new_link)" $D "$(open_link)"
expect "2: a new link made while the old one is opened: the old one is refused" \
  "$no_access" link_not_found

# ------------------------------------------------------------------ a link against stopping it
share_again() { do_as $A "update public.lists set share = 'link' where not is_main"; }

reset_world
race $D "$(open_link)" $A "$stop_link"
share_again
expect "3: opened while sharing stops: no access, also once shared by link again" "$no_access"

reset_world
race $A "$stop_link" $D "$(open_link)"
share_again
expect "4: sharing stopped while the link is opened: refused, and no access later" \
  "$no_access" link_not_found

# Stopping takes the list first and the link second. Opening must take them in the same order,
# or the two can wait for each other.
reset_world
race $A "select 1 from public.lists where id = '$list' for no key update" $D "$(open_link)" \
  "$stop_link"
expect "5: opening takes the list before the link, so stopping it cannot deadlock" \
  "$no_access" link_not_found

reset_world
race $D "$(open_link)" $A "delete from public.lists where id = '$list'"
expect "6: opened while the category is deleted: the delete goes through" \
  "not exists (select 1 from public.lists where id = '$list') and $no_access"

# ------------------------------------------------------------------ a link against a block
unblock() { do_as "$1" "delete from public.blocks"; }

reset_world
race $D "$(open_link)" $A "$block_dan"
unblock $A
expect "7: opened while being blocked: no access, also after Unblock" "$no_access"

reset_world
race $A "$block_dan" $D "$(open_link)"
unblock $A
expect "8: blocked while opening the link: refused, and no access after Unblock" \
  "$no_access" link_not_found

reset_world
race $D "$(open_link)" $D "$block_anna"
unblock $D
expect "9: opening a link while blocking its owner: no access afterwards" "$no_access"

# ------------------------------------------------------------------ Accept against a block
invite() {
  do_as $A "insert into public.invites default values"
  invite_code=$(q "select code from public.invites")
}

reset_world
invite
race $D "select public.accept_invite('$invite_code')" $A "$block_dan"
expect "10: Accept while being blocked leaves no contact" "$no_contact"

reset_world
invite
race $A "$block_dan" $D "select public.accept_invite('$invite_code')"
expect "11: blocked while pressing Accept: refused, no contact" "$no_contact" invite_not_found

reset_world
invite
race $D "select public.accept_invite('$invite_code')" $D "$block_anna"
expect "12: Accept while blocking the inviter leaves no contact" "$no_contact"

# ------------------------------------------------------------------ I'll buy it against a block
open_first() {
  reset_world
  do_as $D "$(open_link)" >/dev/null
}
reserve() { echo "insert into public.reservations (wish_id) values ('$wish')"; }

open_first
race $D "$(reserve)" $A "$block_dan"
expect "13: I'll buy it while being blocked leaves no reservation" "$no_reservation"

open_first
race $A "$block_dan" $D "$(reserve)"
expect "14: blocked while pressing I'll buy it: refused, no reservation" \
  "$no_reservation" 'row-level security'

open_first
race $D "$(reserve)" $D "$block_anna"
expect "15: I'll buy it while blocking the owner leaves no reservation" "$no_reservation"

# ------------------------------------------------------------------ Accept holds nothing while it waits
# A block holds the pair's lock and can wait for someone deleting an account, who
# needs the invite row. So Accept must not hold that row while it waits for the lock.
# The inviter taking the invite back inside the block's session stands for that.
reset_world
invite
race $A "$block_dan" $D "select public.accept_invite('$invite_code')" \
  "delete from public.invites"
expect "16: Accept takes the pair's lock before the invite, so it cannot deadlock" \
  "$no_contact" invite_not_found

# Each pair of people has its own lock, so what makes an invite single-use is its row lock.
reset_world
q "insert into auth.users (id) values ('$E')"
invite
race $D "select public.accept_invite('$invite_code')" $E "select public.accept_invite('$invite_code')"
expect "17: two people accept one invite at once: only the first becomes a contact" \
  "(select count(*) from public.connections) = 1" invite_used

# ------------------------------------------------------------------ I'll buy it against a removed contact
# Anna and Dan are contacts, and Dan sees the lamp because of it.
contacts() {
  reset_world
  q "insert into public.connections (user_a, user_b) values ('$A', '$D')"
  do_as $A "update public.lists set share = 'contacts' where is_main"
}
remove_contact="delete from public.connections"
n=17
for who in $A $D; do
  by=$([ "$who" = "$A" ] && echo "the owner" || echo "the one buying")

  contacts
  race $D "$(reserve)" "$who" "$remove_contact"
  n=$((n + 1))
  expect "$n: I'll buy it while $by removes the contact leaves no reservation" "$no_reservation"

  contacts
  race "$who" "$remove_contact" $D "$(reserve)"
  n=$((n + 1))
  expect "$n: $by removes the contact while I'll buy it is pressed: refused, no reservation" \
    "$no_reservation" 'row-level security'
done

# A link opened before goes with the contact, and opening it again lets Dan buy after all.
contacts
do_as $D "$(open_link)" >/dev/null
race $A "$remove_contact" $D "$(reserve)"
expect "22: removed while pressing I'll buy it, with a link opened before: refused" \
  "$no_reservation and $no_access" 'row-level security'
second_out=$(do_as $D "$(open_link); $(reserve)" 2>&1) || true
expect "23: opening the link again, they can buy it" "exists (select 1 from public.reservations)"

# ------------------------------------------------------------------ choosing a person against the end of a contact
# For a category and for a wish; the contact is removed or one blocks the other, by either of the two.
choose_list() { echo "insert into public.list_shares (list_id, person_id) values ('$list', '$D')"; }
choose_wish() { echo "insert into public.wish_audience (wish_id, person_id) values ('$wish', '$D')"; }
no_choice="not exists (select 1 from public.list_shares) and not exists (select 1 from public.wish_audience)"

n=23
for choose in choose_list choose_wish; do
  what=$([ "$choose" = choose_list ] && echo "a list" || echo "a wish")
  for end in "$A|$remove_contact|the owner removes the contact" \
    "$D|$remove_contact|the chosen person removes the contact" \
    "$A|$block_dan|the owner blocks them" \
    "$D|$block_anna|the chosen person blocks the owner"; do
    IFS='|' read -r who sql told <<<"$end"

    contacts
    race $A "$($choose)" "$who" "$sql"
    n=$((n + 1))
    expect "$n: chosen for $what while $told: no choice left" "$no_choice and $no_contact"

    contacts
    race "$who" "$sql" $A "$($choose)"
    n=$((n + 1))
    expect "$n: $told while they are chosen for $what: refused" \
      "$no_choice and $no_contact" 'row-level security'
  done
done

# Several people chosen in one statement.
two_contacts() {
  contacts
  q "insert into auth.users (id) values ('$E')"
  q "insert into public.connections (user_a, user_b) values ('$A', '$E')"
}
choose_both() { echo "insert into public.list_shares (list_id, person_id) values ('$list', '$D'), ('$list', '$E')"; }
block_eva="insert into public.blocks (blocked_id) values ('$E')"

two_contacts
race $A "$(choose_both)" $A "$block_eva"
expect "40: two chosen at once while one is blocked: only the other stays chosen" \
  "(select array_agg(person_id) from public.list_shares) = array['$D'::uuid]"

two_contacts
race $A "$block_eva" $A "$(choose_both)"
expect "41: one blocked while two are chosen at once: refused whole" \
  "$no_choice" 'row-level security'

# ------------------------------------------------------------------ against an account that is being deleted
# A deletion holds the profile and then ends the contacts. Holding the profile and removing the
# contact in one session stands for it: whoever chooses or reserves must take the profile before
# the contact, or the two can wait for each other.
hold_profile() { echo "select 1 from public.profiles where id = '$1' for update"; }

contacts
race $D "$(hold_profile $D)" $A "$(choose_list)" "$remove_contact"
expect "42: choosing someone whose account is going waits before the contact" \
  "$no_choice" 'row-level security'

contacts
race $A "$(hold_profile $A)" $A "$(choose_wish)" "$remove_contact"
expect "43: choosing while the owner's account is going waits before the contact" \
  "$no_choice" 'row-level security'

contacts
race $D "$(hold_profile $D)" $D "$(reserve)" "$remove_contact"
expect "44: I'll buy it while one's account is going waits before the contact" \
  "$no_reservation" 'row-level security'

contacts
race $A "$(hold_profile $A)" $D "$(reserve)" "$remove_contact"
expect "45: I'll buy it while the owner's account is going waits before the contact" \
  "$no_reservation" 'row-level security'

# ------------------------------------------------------------------ "Undo" against a reservation that changes hands
# The first session holds off removals and, before it commits, gives Dan's reservation to Eva.
# So Dan's "Undo" has seen his own, and removes after it is Eva's.
contacts
q "insert into auth.users (id) values ('$E')"
do_as $D "$(reserve)"
race $A "reset role; lock table public.reservations in share mode" $D "select public.unreserve_wish('$wish')" \
  "delete from public.reservations;
   insert into public.reservations (wish_id, reserved_by) values ('$wish', '$E')"
expect "47: \"Undo\" as the wish passes to another leaves theirs" \
  "(select array_agg(reserved_by) from public.reservations) = array['$E'::uuid]"

# ------------------------------------------------------------------ what the owner can read
# Not two at once, but it takes what one transaction cannot show: reserving and "Undo" are
# committed, and compared before and after: the value of every column of every table as Anna
# selects it, the system columns too, or that it is refused, what her own functions answer, and
# how "I'll buy it" answers her on each of her wishes.
# Rows and notices are gathered apart: psql can mix the two differently from one run to the next.
owner_reads() {
  do_as $A "do \$\$
    declare t record; c record; v text;
    begin
      for t in select r.oid, n.nspname, r.relname from pg_class r
               join pg_namespace n on n.oid = r.relnamespace
               where n.nspname in ('public', 'storage') and r.relkind in ('r', 'v', 'm', 'p')
               order by 2, 3 loop
        for c in select attname from pg_attribute
                 where attrelid = t.oid and not attisdropped order by attnum loop
          begin
            execute format('select string_agg(x.%I::text, %L order by x.%I::text) from %I.%I x',
                           c.attname, ',', c.attname, t.nspname, t.relname) into v;
          exception when insufficient_privilege then v := 'refused';
          end;
          raise notice '%.% = %', t.relname, c.attname, v;
        end loop;
      end loop;
    end \$\$;
    select * from public.reservations_of('$A');
    select * from public.my_reservations();
    select public.unreserve_wish('$wish');
    select public.unreserve_wish('$vase');
    do \$\$
    declare w uuid;
    begin
      for w in select id from public.wishes order by title loop
        begin
          insert into public.reservations (wish_id) values (w);
          raise notice 'reserved';
        exception when insufficient_privilege then raise notice '%', sqlerrm;
        end;
      end loop;
    end \$\$;
    select * from public.list_openers('$list');
    select * from public.blocked_people();
    select * from public.preview_invite('$invite_code');
    select * from public.search_profiles('dan')" 2>"$tmp/notices" ||
    { cat "$tmp/notices" >&2; return 1; }
  cat "$tmp/notices"
}

contacts
q "insert into auth.users (id, raw_user_meta_data) values ('$E', '{\"display_name\":\"Eva\"}')"
do_as $E "$(open_link)" >/dev/null
do_as $A "insert into public.wishes (title) values ('Vase')"
vase=$(q "select id from public.wishes where title = 'Vase'")
q "insert into storage.objects (bucket_id, name) values ('wish-images', '$A/lamp.jpg')"
invite
owner_reads >"$tmp/before"
# Dan is a contact; Eva only opened the link.
do_as $D "insert into public.reservations (wish_id) values ('$vase')"
do_as $E "$(reserve)"
owner_reads >"$tmp/reserved"
# Anna's own "Undo" just ran in there, and removed neither.
[ "$(q 'select count(*) from public.reservations')" = 2 ] || { echo "the owner's calls changed a row" >&2; exit 1; }
do_as $D "select public.unreserve_wish('$vase')" >/dev/null
do_as $E "select public.unreserve_wish('$wish')" >/dev/null
[ "$(q 'select count(*) from public.reservations')" = 0 ] || { echo "\"Undo\" left a row" >&2; exit 1; }
owner_reads >"$tmp/undone"
grep -q "wishes.title = Lamp,Vase" "$tmp/before" || { cat "$tmp/before" >&2; exit 1; }
for after in reserved undone; do
  if diff "$tmp/before" "$tmp/$after" >"$tmp/diff"; then
    ok "46 ($after): the owner's columns, functions and refusals answer as before"
  else
    fail "46 ($after): the owner is answered differently: $(grep '^>' "$tmp/diff" | sed 's/^> NOTICE:  //; s/ = .*//' | tr '\n' ' ')"
  fi
done

if [ "$failures" -ne 0 ]; then
  echo "$failures race checks FAILED"
  exit 1
fi
echo "All race checks passed."
