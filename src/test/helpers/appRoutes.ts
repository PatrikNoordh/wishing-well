// The app's own routes, for tests that walk through it.
import * as nativeIntent from '@/app/+native-intent';
import NotFoundRoute from '@/app/+not-found';
import RootLayout from '@/app/_layout';
import TabsLayout from '@/app/(tabs)/_layout';
import WishesRoute from '@/app/(tabs)/index';
import MeRoute from '@/app/(tabs)/me';
import PeopleRoute from '@/app/(tabs)/people';
import ReservedRoute from '@/app/(tabs)/reserved';
import AddRoute from '@/app/add';
import BlockedRoute from '@/app/blocked';
import DeveloperRoute from '@/app/developer';
import EditWishRoute from '@/app/edit/[id]';
import InviteRoute from '@/app/invite/[code]';
import ListLinkRoute from '@/app/l/[code]';
import OnboardingRoute from '@/app/onboarding';
import PersonRoute from '@/app/person/[id]';
import PersonWishRoute from '@/app/person-wish/[id]';
import ProfileRoute from '@/app/profile';
import SignInRoute from '@/app/sign-in';
import WelcomeRoute from '@/app/welcome';
import WishRoute from '@/app/wish/[id]';

export const appRoutes = {
  _layout: RootLayout,
  '+native-intent': nativeIntent,
  '+not-found': NotFoundRoute,
  'sign-in': SignInRoute,
  onboarding: OnboardingRoute,
  welcome: WelcomeRoute,
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': WishesRoute,
  '(tabs)/people': PeopleRoute,
  '(tabs)/reserved': ReservedRoute,
  '(tabs)/me': MeRoute,
  add: AddRoute,
  blocked: BlockedRoute,
  developer: DeveloperRoute,
  profile: ProfileRoute,
  'wish/[id]': WishRoute,
  'edit/[id]': EditWishRoute,
  'person/[id]': PersonRoute,
  'person-wish/[id]': PersonWishRoute,
  'l/[code]': ListLinkRoute,
  'invite/[code]': InviteRoute,
};
