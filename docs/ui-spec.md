# UI spec

Every screen, what it shows and does, and its states. UI text is quoted by its English text from `src/locales/en.json`; the Swedish translation lives in `src/locales/sv.json`, and the terms used for both are in [UI terms](#ui-terms-en--sv) at the end. The app starts in Swedish for users (`CLAUDE.md` § Language). Visual design comes from the design system artifact (https://claude.ai/artifact/FM4zenrV1VAiiQ1M81sn1o; `docs/decisions/0010-look-and-pictures.md`: calm PawPals colours with a cream-to-sage gradient, off-white cards, one terracotta accent, Inter headings over Nunito text, a wink of humour in the words) and the building blocks in `src/components/ui/` (WISH-3, WISH-4). Sharing follows `docs/decisions/0007-sharing-model.md`.

## Navigation

Four bottom tabs around one big action in the middle (`docs/decisions/0012-tabs-and-icons.md`):

| Tab | Screen | |
|---|---|---|
| **Wishes** | "All" with category chips (My wishes) | Start screen |
| **People** | Contacts and invites | |
| — | **Add** (round terracotta camera button, always visible, in the middle of the tab bar) | Opens the camera at once (at most two taps) |
| **Reserved** | What I am buying | |
| **Me** | Profile and settings | |

The tab labels grow with the system font size up to 1.2 times and then stop, so four fit beside the camera at 360 dp in both languages. The icons and each screen's title say the same thing.

The profile avatar in the header of **Wishes** also opens **Me**. Icons come from Lucide.

## Screens

### Sign-in
- "Wishing Well" and the slogan (`app.slogan`: "Ooh, I want one of those!" in `en.json`, its Swedish translation in `sv.json`) above the form.
- Email field → "Send code" → six-digit code field → signed in.
- States: sending, wrong code, expired code (with "Send a new code"), no network.
- The code is typed in six boxes, takes a pasted code and signs in on the sixth digit; "Sign in" tries again after a failure, and "Use another email" goes back.
- A link opened while signed out (an invite or a list) waits and opens after sign-in, and after onboarding for a new person. It is kept until the app closes, taken once, and dropped on "Log out".
- Until the backend exists, any six digits work, no email is sent, `anna@example.com` (and the other made-up names) is that person and any other address is a new one.

### Onboarding (first sign-in)
- "What's your name?" (display name, required), birthday (optional, year optional), then two sentences: "Your wishes are yours alone until you choose to share them. Your contacts see your name and birthday." Then "Continue", on to the welcome (or to the link that was opened). "Log out" leaves it.
- Birthday is day, month and an optional year. The day must exist. A year has four digits, from 1905, and does not lie ahead; a wrong year gets its own message. The three fields are side by side, or under each other when the text is large.
- A name is required, has to show something (spaces and invisible characters alone are no name) and is never an email address: one with an address in it is refused ("Write a name, not an email address. Others see it.").

### Welcome (after the first sign-in)
- "Welcome to Wishing Well" and three short points: a photo of what you want lands on your list; anyone who can see one of my lists also sees my name and birthday (onboarding has just said it of contacts, and that wishes are mine until shared); someone I share a wish with can choose "I'll buy it", and I never see that.
- "Snap something" opens the camera in the welcome's place, so going back from there leads to "All". "Skip" and the phone's back lead to "All". The camera is asked for only once it is opened.
- With onboarding that is two screens, and then the camera. Nothing on the phone remembers that the welcome was shown: only saving the first name leads to it, so it comes once. Someone who came by an invite or a list link goes to the link and gets no welcome.

### An address no screen has
- Such as an invite or a list link without its code, signed in or out: "There is nothing at this address." in the app's language, with "Back", which leads to the start screen, or to the way in for someone signed out or not set up.

### My wishes ("All")
- Header: "All", a sharing line under it ("Only you can see this" / "Shared with all your contacts" / "Shared with Bo, Cleo +2"), tap to change. It is about the list, but says "Only you can see this" only when nobody else sees a wish in it either; a list that is not shared while others see some of its wishes, through "All", another category or a wish's own choice, says "Not shared, but others can see some wishes". It says so too when those others are all contacts and there is none yet, as the ones added later will see the wishes.
- **Category chips** in a horizontal row: "All", "Christmas", "Birthday", "Home decor" …, and "New category" with a plus, last. A chip filters the grid; a long-press opens the category's menu (share, rename, delete).
- A grid of wish cards: photo, title, price and shop.
- **Glass label** in the top-left corner of each photo, on my own cards only: who sees the wish, whichever way. "Everyone", "Bo, Cleo +2", "Only me", "Anyone with the link". A link reaches those who open it, and contacts see the wish without it, so a wish shared both ways names both, the link first: "Link + everyone", "Link + Bo, Cleo +2"; a screen reader hears "all your contacts and anyone with the link". The words never say fewer people than can see the wish, also in the sentences before "Save" and "Done". Tap opens **Who can see this?**.
- While who sees a wish or list is being read, the label and the sharing line say "Checking…"; after a failed read, "Not known", with "Try again". Old data is never used to say "Only me". A saved name and photo show at once, before that read.
- **Never** any sign of reservations.
- Empty: "Your first wish", the slogan under it, and a button to the camera.

### A category (mine)
- The same grid filtered to the category, with the category's own sharing line and "Share".
- Beside the name, a menu button ("Options for Christmas") with "Rename" and "Delete category", the same menu as a long-press on the chip, with "Share" first. "Delete category" asks first ("Delete “Christmas”?", "The category is removed. Its wishes stay in All.", with "and its link stops working" for a list shared by link). The sharing is read again for the question; while it is not known, it says "If it is shared by link, the link stops working."
- "Choose wishes": every wish of mine with a checkbox, applied on "Done"; closing changes nothing. With no wishes at all: "No wishes yet. Close this and press “Snap something”." For a shared category the sheet says above "Done" what the category gives ("After “Done”, this category lets all your contacts see the wishes you check."). A wish with its own choice says so. The wishes give way to that line and any error, which are never squeezed. At a large font, where one card fits in a row, and after an error, both lie over the wishes and scroll with them, whole, so "Done" stays in reach.

### New category and Rename
- A sheet with "Name" (required, at most 60) and "Save". Two categories cannot have the same name, whatever the case of the letters, and none can be called "All", in either language, whichever the app is in. "Rename" to a name that another phone has just taken is refused with the same words.
- Someone with no category yet gets suggestions: "Christmas", "Birthday", "Home decor", "Kitchen", "Garden". A suggestion fills the name; "Save" makes the category, which is then shown.
- "Save" waits until the lists have been read, and a new category is looked for once more before it is made, so a retry never makes a second one of the same name.
- While saving, nothing can be typed or chosen. A failure after the sheet is closed is told in a toast ("“Kitchen” could not be saved.").

### Share (for "All" or a category)
- Opens from the sharing line, from "Share" under it, and from a category's menu.
- "Only me" (default) · "All my contacts" (one tap chooses them all) · "Chosen people" (checkboxes for my contacts, under it; without any: "No contacts yet." and "Invite someone with “Invite” on People.", as also under "Only chosen people" on a wish) · "Anyone with the link".
- Nothing is written before "Done", and closing changes nothing. Until the sheet has read the sharing, the contacts and any earlier choice of people no choice is claimed and none can be made: the options and people are disabled, and announced so. The same while it reads again, such as after a reconnect. A choice already tapped stays, and "Done" waits for the read. After a failed read there is "Try again", and the sheet can always be closed. An earlier choice of people is shown ticked when "Chosen people" is chosen again.
- "Chosen people" with nobody checked cannot be saved ("Check at least one person, or choose “Only me”.").
- The sheet never claims fewer people than can see the wishes. Under "All" it says that "All" holds every wish. Under a category it says who sees "All", and so these wishes too. Under either, whichever choice is made, it says when others also see some wishes, through a shared category or a wish's own choice, and only then. "Done" waits until all of that is read.
- Under "Anyone with the link" the sheet says that contacts need to open the link too: a list shared by link is no longer shown to them by itself. Choosing it and pressing "Done" makes the link, and the sheet stays open to show it; "Done" then closes. Leaving it asks first ("Stop sharing by link?", "Stop the link"). The question is only ever the answer to that "Done": if the link ends elsewhere while it is up, it closes and does not come back by itself. A link that turns out to be gone is not waited for: the lists are read again, and the link once more.
- "Done" writes over no sharing the sheet did not show. If "Done" reads a sharing saved on another phone that the sheet had not shown, and that is not what "Done" asks for (or, between two sets of chosen people, part of the way there), nothing is written; if it is saved while the writes are on their way, the sharing is not switched. Either way: "This has changed since you looked. Check who sees it, then press “Done” again." What was tapped stays, so the next "Done" saves that, unless another change has been saved elsewhere since the sheet read after the message. What two phones saving at the same moment can still do is in `docs/data-safety.md` (Two phones).
- A save that fails says so ("Who sees “All” could not be saved."), and "Done" again finishes it.
- For a list shared by link: the link (`wishingwell://l/<code>`) with "Copy link" (then "Copied") and "Share" (share sheet), "New link" ("Make a new link?", "The old link stops working, also for people who have already opened it."), and "Opened by" with names, never a birthday ("Nobody has opened it yet."). Under the two buttons: "Anyone who has the link and signs in can see the list. Only send it to people you want to see it."
- The link and the names are shown, and the three buttons work, only once they have been read, and again while they are re-read ("Checking the link…"). "Copy link" and "Share" read the link again at the press, so a link that another phone replaced before that read is not handed out, and none is for a list it had stopped sharing by link. "New link" replaces only the link that was on screen when it was pressed; another one says so and stays. Only one of "Copy link" and "Share" is on its way at a time. "New link", or a "Done" that ends the link, calls off a "Copy link" or "Share" that has not handed the link out yet, and says that it was not copied or shared. Without network "Done", "New link", "Copy link" and "Share" say at once that it was not done, and nothing is sent when the network is back. A "Done" on a wish that is waiting for an edit of the same wish to be saved is sent, or fails, when its turn comes. What was said about the link is taken back when another choice is tapped. A failure that lands after the sheet is closed is told in a toast, unless the person has logged out.

### The first-time hint
- On "All", once there is a wish and while no list is shared: "A new wish is private: nobody else sees it until you share “All” or a category it is in. …", with "Share “All”" and "Got it". Either answers it for good on this phone. While the lists are being read again or written, the card keeps its place and says nothing.

### Who can see this? (one wish)
- Opens from the glass label, on the card and on the wish itself, and from "Who can see this?" on the wish. The label on a card is a button of its own, at least 48 dp to touch, named "Who can see “Sofa”: Only me".
- "Same as the lists" (default) — with who that is right now and how, a line for each shared list: "Via All: all your contacts", "Via Christmas: Mum, Bo", "Via Birthday: anyone with the link", or that its lists are not shared.
- "Only chosen people" — checkboxes for my contacts, pre-filled with the contacts who see it now, also those who came by link. Someone who came by link and is not a contact cannot be checked, and the sheet says so. With nobody checked it cannot be saved.
- "Only me".
- Says: "Your choice here wins over the lists."
- As under Share, no choice can be made while the sheet reads, also again: the options are disabled, and announced so, and the checkboxes are not drawn.
- A choice applies on "Done"; closing changes nothing. When what the sheet said is no longer so, also when a list of the wish was opened to all contacts and the same people see it for now, or "Done" meets a choice for the wish saved on another phone that the sheet had not shown (other than as for Share, above), it stays open: "This has changed since you looked. Check who sees it, then press “Done” again." What was tapped stays, so the next "Done" saves that, unless another change has been saved elsewhere since the sheet read after the message. What two phones saving at the same moment can still do is in `docs/data-safety.md` (Two phones).
- A wish someone has reserved looks and behaves like any other here.
- On a new wish that is not saved yet, "Done" answers the question, "Only me" included: "Save" then says "Saving does not change who can see it." and leaves it. If the wish was saved from another phone before this one wrote its photo to it, the form says the same words once the photo is saved, and "Save" leaves who sees it. If that happens later, before "Save", "Save" writes nothing and says "This wish has changed since you opened it, so saving now leaves who can see it as it is. Press “Save” again."; the next "Save" writes the rest.

### A wish (mine)
- Photo, title, price and shop, link ("Open in shop"), note, categories (chips, editable), the glass label.
- From epic 5: offers, cheapest first ("Cheapest" on the first), each with shop, price and "price checked <time>".
- Actions: edit, categories, "Who can see this?", delete.
- Under the photo: "Change photo", or "Add photo" for a wish without one. It opens a sheet with "Take a photo" and "Choose a photo", and what is picked is saved at once. Nothing else about the wish changes, and whoever sees the wish sees the new photo.
- While a new photo is on its way, the photo says "Uploading…", here and on its card. A failed one says "Not saved", with "Try again" and "Discard photo" under it ("This photo is not saved yet. …"); "Change photo" picks another. The old photo is kept until the new one is saved.
- A photo that fails while its wish is not on screen is told in a toast ("The photo of “Sofa” could not be saved."). A photo found to have been saved from another phone meanwhile is not written over ("“Sofa” has a newer photo already, so yours was not used.").
- "Categories" opens a sheet with a checkbox per category, applied on "Done"; closing changes nothing. Above "Done" it says who will see the wish ("After “Done”, all your contacts can see it."), or that its own choice stays. "Done" waits while who would see it is not known.
- "Edit" opens the form below. "Delete wish" asks first ("Delete “Sofa”?", "The wish and its photo are removed from All and from your categories. This cannot be undone."), with the same question and the same steps whether or not anyone has reserved it, and then goes back.

### The wish form (in "Add" and "Edit wish")
- Title (required), link, price, currency, shop and note, with the database's limits.
- A link without "https://" gets it added; only web addresses are taken.
- A price is written "1 299,50" or "1299.50", with at most two decimals. The currency is three letters, "SEK" until changed, and is kept only with a price.
- A field that cannot be read says what to write, and nothing is saved until it is right. The field may be out of sight, so beside "Save" the form names the ones to check ("Check these above: Link, Price.").
- Leaving with unsaved changes asks first ("Discard your changes?", "Cancel" or "Discard").
- "Edit wish" changes nothing about who sees the wish, and writes only the fields that were changed (a price together with its currency).
- While a form is being saved its fields cannot be changed.
- A save or a delete closes only its own screen. Answered while another screen lies on top, it closes when its screen is seen again.
- A save or a delete that fails after its screen is left or covered is told in a toast ("Your changes to “Sofa” could not be saved.", "“Sofa” could not be deleted."), to the person who made it only.

### Add
1. Camera opens at once; switch to gallery, or "Paste link" (epic 4).
2. After the photo: the wish is saved at once as "Only me", in "All" (and in the category chip that was selected, if any), and the edit form opens with the photo, which says "Uploading…" until it is saved. Nothing waits for it: the form can be filled in, saved and left. Only once the photo is saved on the wish, the wish is read again, and "Save" waits that moment until the form can say who will see it. A failed upload can be retried or replaced on the form, or later on the wish. Title is required.
   - "Choose a photo" opens the system's picker, which shows the latest images first; a screenshot works like any photo.
   - Android may close the app while the camera is open. The photo it kept then goes to the category that was selected, or to the wish that was getting a new photo.
   - A wish that cannot be saved after "Add" is left is told in a toast ("Your new wish could not be saved. Add it again.").
   - The form says "Only you can see it now." and who will see it once saved, or that it stays private because the lists are not shared, or that this is not known right now.
   - "Save" writes the form and "Same as the lists" in one go. It waits while who will see the wish is being checked; when that is not known, the form says so and offers "Try again". If the owner has chosen who sees the wish meanwhile, "Save" writes only the form. Leaving the form is always possible (it asks first when something is typed) and keeps the wish as it is, "Only me" unless chosen otherwise.
3. From epic 5: "Looking for prices…" while the AI works; then a sheet **"Is this right?"** with the suggested name and offers. One tap accepts; everything can be edited; "Search yourself" opens the browser.

### People
- "Invite", my contacts, my open invites (with "Revoke"), and a field, "A link someone sent you", with "Open link". With no contacts: "No contacts yet." and "Press “Invite” and send the link to someone you know."
- "Lists opened by link": the lists of people who are not my contacts that I have opened by link and can still see, one row each under the owner's name with the list's name ("All" for the main list), never a birthday. A row opens that list alone, as the link did. It stands after my contacts, or above "No contacts yet." when there are none. A contact's lists are on their own page. A list leaves it when its link stops or is replaced, and with a block.
- "Invite" makes an invite and opens the share sheet with a few words and `wishingwell://invite/<code>`. It works once, for at most 7 days. Without network it says that no invite was shared. No share sheet comes up if People has been left meanwhile; that is said instead.
- "Revoke" removes the invite without a question, and its link stops working. If it had already been accepted, the new contact shows.
- The field takes a pasted invite or list link, also with the message around it, for chat apps that do not make the link tappable. A link may be followed by punctuation, "…", invisible characters or the marks chat apps use for bold and code, and a good link after a broken one is found. A code in capitals is not taken: codes are made and compared in lower case. Anything else: "Paste an invite or list link from Wishing Well."
- A contact's row opens their page. There, the menu beside their name ("Options for Bo") has "Remove contact" and "Block". "Remove contact" asks first ("Remove Bo as a contact?"): neither sees what the other has shared, also through a link opened before, reservations between the two are removed, and someone who still has a link can open it again. The question is the same whether or not anything is reserved. Then back to People.

### Block
- "Block" is in the menu beside a person's name: on their page, contact or not, and on a list their link led to. For someone who opened my link and is no contact, whose page I cannot see, the same menu is on their name under "Opened by".
- It asks first ("Block Bo?"): "You will no longer see or reach each other. Any contact between you, what you have chosen to share with each other and any reservations between you are removed. Bo is not told." The question is the same whether or not anything is reserved.
- From their page it leads to People; under "Opened by" their name goes and the sheet stays. What the phone held about them is dropped and read again, so their page says "This person cannot be shown."
- A block that is not confirmed says so ("It could not be confirmed that Bo was blocked.", with the reason), in place, or in a toast after the screen or sheet is left.
- The blocked person is told nothing: they get the same words as for anything that is gone ("This person cannot be shown.", "This link no longer works. Ask for a new one.", "This invite no longer works. Ask for a new one.").

### A list link (opened from a link)
- Signs in first if needed, then opens the list as on "A person", filtered to that list: owner's name, the list's name, its cards, reserve.
- No invite button: becoming contacts still goes through an invite from one of the two.
- Errors: `link_not_found` → "This link no longer works. Ask for a new one." (the same message for every reason).

### Invite (opened from a link)
- "Anna wants to add you as a contact." → "Accept" / "Not now".
- After accepting: "You're now contacts. Anna chooses what you get to see.", then what Anna can see of mine: "Nothing of yours is shared with Anna yet.", or, when a list shared with all contacts, a link Anna had opened or an earlier choice already reaches them, "Anna can already see something you have shared." While that is not known it says "Checking what Anna can see…", and after a failed read "Try again"; neither is claimed. A "Share “…”" button for "All" and for each category opens the Share sheet. Nothing is shared by itself. "Done" goes to People.
- Errors: used, expired, already contacts, not found — each with its own message, shown after "Accept". Before it, an unknown, used or expired invite answers alike: "This invite no longer works. Ask for a new one." My own invite says "This is your own invite.", with nothing to accept. Until my invites have been read there is no "Accept" (skeleton, or the error with "Try again"), so my own is never offered as someone else's.
- While "Accept" is on its way, "Not now" is off, and the invite is never said not to work: if it can no longer be read, the screen waits for the answer. If the screen is left some other way, a toast says "You and Anna are now contacts. What you share with all your contacts reaches Anna."
- If Anna has ended the contact before it is read: "You and Anna are not contacts any more."
- "Accept" with no answer keeps the question, with the error. If the invite then turns out to be used up, or gone, it says "This invite can no longer be used. If “Accept” went through, Anna is under People. Otherwise ask for a new one."
- An "Accept" that fails after the screen is left is told in a toast ("Anna’s invite was not accepted." or "Anna’s invite could not be confirmed. Check People.", with the reason). Once one "Accept" has gone unanswered, a later refusal is told as "could not be confirmed", without a reason: the first may have gone through.

### A person
- Name, birthday ("Birthday in 12 days"). The count follows the date: at midnight also while the screen is open, and when the app or the screen is shown again.
- **"All I can see"** and chips for the categories shared with me. Nothing hints at what I cannot see.
- Cards with photo, title, price, shop and **"Reserved"** or **"I'll buy it"**. My own reservation shows "You're buying it" and "Undo". When the person who has it is my own contact, the card says "Reserved by Bo"; for anyone else, someone who came by a list link or a person across a block too, it says "Reserved" and nothing more, as it also does when the contacts cannot be read. If someone else reserved it a moment earlier: "Someone got there first".
- The reserve buttons are off while a reservation is on its way and until what is taken has been read again, also when that read fails. Two presses before the screen is drawn again write once.
- What changed is announced once, with the wish's name ("You're buying “Reading lamp”", "You're no longer buying “Reading lamp”"), and "I'll buy it" and "Undo" are one button, so a screen reader stays on it.
- A press that is refused or fails is told in a toast: the reason on the screen itself, and after it is left with the wish's name too ("“Reading lamp” was not reserved. Someone got there first", "It could not be confirmed that you are buying “Reading lamp”. No network. …"). Never to whoever signs in next.
- "Someone got there first" is never said of my own reservation, made a moment ago or on my other phone. A press whose answer was lost, or that finds it already mine, is checked against what is taken first: if it is so, nothing is said but the usual announcement.
- Someone who cannot be seen, for whatever reason: "This person cannot be shown." Nothing shared: "Nothing here yet." and "What Bo shares with you shows up here." An empty category, or an empty list opened by link, says "Nothing here yet." only.
- My own page is "All": a link or an address that leads to myself goes there.

### Someone's wish
- Opens from its card on a person's page and on a list opened by link, and from its row on Reserved. The card and "I'll buy it" are two controls of their own; "Open in shop" on Reserved too.
- Large photo, title, price and shop, the note, "Open in shop" (also for a link that starts with `http`, as on my own wish), and then "I'll buy it", "You're buying it" with "Undo", or "Reserved" (with the name of a contact of mine), as on the card. Note and link can be read before reserving. A missing part leaves no gap.
- No glass label and no categories: nothing says who else sees it, which lists it is in or that anything is hidden.
- A wish that cannot be seen, for whatever reason (taken back, deleted, blocked, no longer a contact, never shared, no such address): "This wish cannot be shown.", with no title above it and the same "Back".
- A press that is refused is told on this screen also when the wish has turned into "This wish cannot be shown." by then ("You can no longer do that."), in the same words whatever the reason. Announcements and what is told after the screen is left are as on the card.
- My own wish at this address goes to "A wish (mine)", before anything about reservations is asked for.
- Loading, an error with "Try again", and the note above what was loaded before when reading again fails. It is read again when shown again, when the app comes to the front and on a pull. A second press on a card does not open it twice.

### Reserved
- Everything I have reserved, grouped by person: photo, title, price, link.
- People in order of their names; a person's row opens their page, and a card opens "Someone's wish". Under each card, as controls of their own: "Open in shop", the box "Bought" and "Undo reservation", each said with the wish's name ("Bought: Board game").
- "Bought" is a note to oneself, ticked and unticked at will. It is kept on this phone only, per person, and others go on seeing "Reserved". Above the list it says so: "“Bought” is only for you, on this phone. Others still see “Reserved”." It stays through a log out, is gone on a new phone, and goes when the reservation is undone, here or on the card: reserving the same wish again starts unticked.
- If the phone cannot save a tick, the box stays as it was: "“Bought” could not be saved on this phone." If it cannot read them, or cannot understand what is stored (damaged, or written by a later version), nothing is written over it and there are no boxes: "What you have marked as “Bought” could not be read on this phone."
- "Undo reservation" does not ask first. It behaves as "Undo" on the card: off while a reservation is on its way and until what is taken has been read again, two presses write once, and what goes wrong is told in a toast, with the wish's name once the tab is left.
- A wish that cannot be seen any more, for whatever reason, is left out without a word. If it is only taken back and later shared again, it returns with its "Bought".
- Empty: "Nothing reserved yet."

### Me (profile and settings)
- Name, birthday, language (follow the phone / Swedish / English), theme (follow the phone / light / dark), app version, "Blocked", "Log out", "Delete my account" (confirmation lists what disappears).
- "Edit profile", under my name and birthday, opens a form with the fields and the rules of onboarding. The year stays optional, and emptying all three birthday fields removes the birthday. My contacts, and whoever can see a list of mine, see the name and the birthday.
  - "Save" writes only what was changed, so a change made on another phone stays, and leaves the form. A failed one is told on the form, which keeps what is typed, or in a toast when the form was left ("Your name and birthday could not be saved."). Without network it fails at once and is not sent later. A failed one may still have gone through, so what is then put back is written back when the profile holds what was sent; a field changed elsewhere meanwhile is left alone.
  - Leaving with something typed asks first ("Discard your changes?", "Leaving now does not save what you have typed.").
  - A name that already holds an email address has to be changed before anything is saved, and the form says so above "Save".
- "Delete my account" asks and then says it is not built yet (WISH-10).
- "Blocked" lists the people I have blocked, by name and never a birthday, each with "Unblock" ("You have not blocked anyone." when there are none). It never says who has blocked me. "Unblock" asks first ("Unblock Bo?"): "Nothing comes back: the contact, opened links, reservations and what was chosen to share stay removed." One that is not confirmed says so ("It could not be confirmed that Bo was unblocked.").
- Language and theme apply at once and are remembered on the phone. A setting that cannot be read follows the phone; one that cannot be saved applies until the app closes, and says so.

## States, everywhere

Every screen that loads data has **loading** (skeleton), **empty** (teaches the next step) and **error** (what went wrong, "Try again"). Without network, cached data is shown with a quiet "offline" note and writes wait or fail clearly. Dialogs confirm with the action's own name or "Done", and close with "Cancel".

**Up to date.** What is on screen is read again when the app comes to the front (also after the camera or the share sheet), and when one of the four tabs (My wishes, People, Reserved, Me), a person's page or someone's wish is shown again. Other screens are opened anew each time; one that was only covered, such as a wish's own page, keeps what it has until the app comes to the front. My wishes, People, Reserved, a person's page and someone's wish can also be pulled down to refresh. Each of these asks anew: a read already on its way may be from before the change, so its answer no longer counts. A new read changes nothing that is typed or tapped. While it is on its way the old content stays, but what a sheet or a label says about who can see something says "Checking…". A read that fails keeps what was there, with the note. What a read shows to be gone leaves the screen at once: a share taken back, an ended contact, a replaced link or a block, always with the same words as for anything that is gone.

## Rules

- Works from 360 dp wide, in light and dark mode, with large system fonts.
- All text through `t()`, written in `en.json` first and translated in `sv.json`.
- The owner sees no reservation anywhere: not on a card, not in a count, not in a sort order.
- Others never see a hint of what is not shared with them: no counts of hidden wishes, no names of unshared categories, no glass labels.

## UI terms (en → sv)

The same words for the same things, in both languages. Docs, tickets, PRs and code comments use the English column. This table is the only place in `docs/` where the Swedish terms appear; a new term is added here when its string is added to the locale files.

| English (`en.json`) | Swedish (`sv.json`) |
|---|---|
| All (the main list) | Allt |
| My wishes / Wishes | Mina önskningar / Önskningar |
| People | Folk |
| Reserved (the tab) | Reserverat |
| Reserved (on a card) | Reserverad |
| Reserved by … | Reserverad av … |
| Me | Jag |
| Add | Lägg till |
| Share | Dela |
| Who can see this? | Vem ser den? |
| Only me | Bara jag |
| Stop the link | Stäng av länken |
| Got it | Jag förstår |
| Invite (the button) | Bjud in |
| Invite (the screen) | Inbjudan |
| Invite link | Inbjudningslänk |
| Revoke | Återkalla |
| A link someone sent you | En länk du har fått |
| Open link | Öppna länken |
| Accept / Not now | Godkänn / Inte nu |
| Remove contact | Ta bort kontakten |
| Block / Unblock | Blockera / Avblockera |
| Blocked (the list under Me) | Blockerade |
| All my contacts | Alla mina kontakter |
| Everyone (glass label) | Alla |
| Chosen people | Utvalda personer |
| Only chosen people | Bara utvalda |
| Same as the lists | Som listorna |
| Your choice here wins over the lists. | Ditt val här gäller före listorna. |
| Saving does not change who can see it. | Att spara ändrar inte vem som ser den. |
| Anyone with the link | Alla med länken |
| Link + everyone (glass label) | Länk + alla |
| Copy link / Copied | Kopiera länk / Kopierad |
| New link | Ny länk |
| Opened by | Har öppnat |
| I'll buy it | Jag köper den |
| You're buying it | Du köper den |
| Undo | Ångra |
| Undo reservation | Ångra reservation |
| Bought | Köpt |
| Someone got there first | Någon hann före |
| Nothing reserved yet. | Inget reserverat än. |
| New category | Ny kategori |
| Categories / Choose wishes | Kategorier / Välj önskningar |
| Name / Rename | Namn / Byt namn |
| Delete category | Ta bort kategori |
| Options for … | Val för … |
| Christmas · Birthday · Home decor · Kitchen · Garden (suggested categories) | Jul · Födelsedag · Inredning · Kök · Trädgård |
| Change picture | Byt bild |
| AI image | AI-bild |
| Make the picture nicer | Gör bilden snyggare |
| Cheapest | Billigast |
| price checked <time> | pris hämtat <tid> |
| Is this right? | Stämmer det? |
| Search yourself | Sök själv |
| Looking for prices… | Letar pris… |
| Your first wish | Din första önskan |
| No wishes yet | Inga önskningar än |
| Snap something | Fota något |
| Open in shop | Öppna i butiken |
| Paste link | Klistra in länk |
| Uploading… | Laddar upp… |
| Add photo / Change photo | Lägg till bild / Byt bild |
| Not saved (on a photo) | Inte sparad |
| Discard photo | Släng bilden |
| Invite | Bjud in |
| Invite (the screen's title) | Inbjudan |
| Revoke | Återkalla |
| Accept / Not now | Godkänn / Inte nu |
| Block / Unblock | Blockera / Häv blockering |
| Blocked | Blockerade |
| Remove contact | Ta bort kontakt |
| Settings | Inställningar |
| Delete my account | Radera mitt konto |
| Log out | Logga ut |
| Send code / Send a new code | Skicka kod / Skicka ny kod |
| What's your name? | Vad heter du? |
| All I can see | Allt jag kan se |
| Birthday in 12 days | Fyller år om 12 dagar |
| Lists opened by link | Listor du öppnat med länk |
| Let others find me | Låt andra hitta mig |
| seen at … | sett hos … |
| Family (a group of contacts, later) | Familjen |
| Email / Code | E-post / Kod |
| Sign in / Use another email | Logga in / Byt e-postadress |
| Name / Birthday (optional) | Namn / Födelsedag (valfritt) |
| Edit profile | Redigera profil |
| Day / Month / Year (optional) | Dag / Månad / År (valfritt) |
| Continue | Fortsätt |
| Language / Theme | Språk / Tema |
| Follow the phone | Följ telefonen |
| Swedish / English / Light / Dark | Svenska / Engelska / Ljust / Mörkt |
| Sending… / Signing in… | Skickar… / Loggar in… |
| Version | Version |
| No birthday added. | Ingen födelsedag tillagd. |
| Try again | Försök igen |
| Done | Klar |
| Cancel | Avbryt |
| Back | Tillbaka |
| Close | Stäng |
| Loading | Laddar |
| Add a wish | Lägg till en önskan |
| Developer screen (development builds only) | Utvecklarsida |
| Only you can see this | Bara du ser |
| Not shared, but others can see some wishes | Delas inte, men andra kan se vissa önskningar |
| Shared with all your contacts | Delas med alla dina kontakter |
| Shared with … | Delas med … |
| Shared with anyone who has the link | Delas med alla som har länken |
| New wish (a wish before it has a name) | Ny önskan |
| This wish is gone | Önskan finns inte längre |
| Take a photo / Choose a photo | Ta en bild / Välj en bild |
| Open settings | Öppna inställningar |
| Title / Note | Titel / Anteckning |
| Link / Price / Currency / Shop | Länk / Pris / Valuta / Butik |
| Edit / Edit wish | Ändra / Ändra önskan |
| Delete wish / Delete | Ta bort önskan / Ta bort |
| Deleting… | Tar bort… |
| Discard / Discard your changes? | Kasta / Kasta dina ändringar? |
| Save | Spara |
| Checking… / Not known (glass label) | Kollar… / Okänt |
| Checking who can see this… | Kollar vem som ser… |
| Who can see this is not known right now | Vem som ser är okänt just nu |
| Only you can see it now. | Bara du ser den nu. |
| It stays private when you save, because its lists are not shared. | Den förblir privat när du sparar, eftersom listorna inte delas. |
| When you save, all your contacts will see it. | När du sparar ser alla dina kontakter den. |
| When you save, … will see it. | När du sparar ser … den. |
| When you save, anyone with the link will see it. | När du sparar ser alla med länken den. |
| Checking who will see it when you save… | Kollar vem som ser den när du sparar… |
| Who will see it when you save is not known right now. | Vem som ser den när du sparar är okänt just nu. |
| Nothing here yet. | Inget här än. |
| What … shares with you shows up here. | Det … delar med dig visas här. |
| Welcome to Wishing Well | Välkommen till Wishing Well |
| Skip | Hoppa över |
| This person cannot be shown. | Den här personen går inte att visa. |
| This wish cannot be shown. | Den här önskan går inte att visa. |
| No contacts yet. | Inga kontakter än. |
| Open invites / Invite link / Valid until … | Väntande inbjudningar / Inbjudningslänk / Gäller till … |
| Birthday today | Fyller år i dag |
| You're now contacts. | Nu är ni kontakter. |
| This invite no longer works. Ask for a new one. | Inbjudan fungerar inte längre. Be om en ny. |
