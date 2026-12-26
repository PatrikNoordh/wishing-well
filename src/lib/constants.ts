// Limits that mirror the database checks in supabase/migrations/ (constants.test.ts).
export const DISPLAY_NAME_MAX_LENGTH = 60;
export const LIST_TITLE_MAX_LENGTH = 60;
export const WISH_TITLE_MAX_LENGTH = 120;
export const WISH_NOTE_MAX_LENGTH = 1000;
export const WISH_URL_MAX_LENGTH = 2048;
export const STORE_NAME_MAX_LENGTH = 120;
export const IMAGE_PATH_MAX_LENGTH = 300;
// What numeric(12, 2) cannot hold.
export const WISH_PRICE_LIMIT = 1e10;
// Room to type the largest price with spaces between the thousands.
export const WISH_PRICE_INPUT_MAX_LENGTH = 20;
// An ISO 4217 code.
export const CURRENCY_CODE_LENGTH = 3;
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;

// Photos are resized and re-encoded to JPEG on the phone before upload.
export const IMAGE_MAX_EDGE_PX = 1600;
export const IMAGE_JPEG_QUALITY = 0.8;

// The one-time code in the sign-in email.
export const SIGN_IN_CODE_LENGTH = 6;

// A birthday is a full date in the schema, but the year is optional in the app: this year
// stands for "not given". It is a leap year, so 29 February fits. To be settled in WISH-8.
export const BIRTH_YEAR_UNKNOWN = 1904;
export const BIRTH_YEAR_MIN = 1905;

// Names offered to someone who has no category yet, each with a text under `category.suggestions`.
export const SUGGESTED_CATEGORIES = [
  'christmas',
  'birthday',
  'homeDecor',
  'kitchen',
  'garden',
] as const;

// How long a toast stays before it leaves on its own.
export const TOAST_DURATION_MS = 4000;
// How far down a sheet's top must be dragged to close it.
export const SWIPE_CLOSE_DISTANCE = 60;

export const DAY_MS = 24 * 60 * 60 * 1000;

// How long after midnight the screens look at the date.
export const MIDNIGHT_MARGIN_MS = 1_000;

// An invite lasts at most this long (invites_max_7_days).
export const INVITE_MAX_DAYS = 7;

// How long the mock data takes to answer, so loading states can be seen. Gone with the mock.
export const MOCK_DELAY_MS = 600;
// A "slow" upload on the developer screen: long enough to leave the screen and come back.
export const MOCK_SLOW_UPLOAD_MS = 8000;

// A wish added from the camera is only its owner's until the form is saved, which writes the
// name and lets it follow its lists in one go (docs/decisions/0007-sharing-model.md).
export const NEW_WISH_AUDIENCE = 'only_me';
export const NAMED_WISH_AUDIENCE = 'lists';

// A wish added from the camera has no price until the owner or a shop gives one.
export const DEFAULT_CURRENCY = 'SEK';

// Names written out on a glass label before "+2".
export const AUDIENCE_NAMES_SHOWN = 2;

// The grid has two columns while a screen is at least this wide at the system font size, so it
// keeps two at 360 dp and falls to one at very large text.
export const TWO_COLUMN_MIN_WIDTH = 260;

// Four labels share the width of the tab bar, so they grow with the system font size only this
// far. The icons and the titles of the screens say the same thing.
export const TAB_LABEL_MAX_SCALE = 1.2;

// How many wishes the developer screen adds, to try the app with a long list.
export const MANY_WISHES = 300;

// The app's own links. The scheme is the one in app.json.
export const APP_LINK_SCHEME = 'wishingwell://';
export const LIST_LINK_PREFIX = `${APP_LINK_SCHEME}l/`;
export const INVITE_LINK_PREFIX = `${APP_LINK_SCHEME}invite/`;

// Room for a link and the message around it, when both are pasted.
export const PASTED_TEXT_MAX_LENGTH = 1000;

// The most "Bought" marks kept for one person on the phone; the oldest go first.
export const BOUGHT_MARKS_MAX = 500;
