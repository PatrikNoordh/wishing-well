// The app's own routes, for tests that walk through it.
import RootLayout from '@/app/_layout';
import TabsLayout from '@/app/(tabs)/_layout';
import WishesRoute from '@/app/(tabs)/index';
import MeRoute from '@/app/(tabs)/me';
import PeopleRoute from '@/app/(tabs)/people';
import ReservedRoute from '@/app/(tabs)/reserved';
import AddRoute from '@/app/add';
import DeveloperRoute from '@/app/developer';
import WishRoute from '@/app/wish/[id]';

export const appRoutes = {
  _layout: RootLayout,
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': WishesRoute,
  '(tabs)/people': PeopleRoute,
  '(tabs)/reserved': ReservedRoute,
  '(tabs)/me': MeRoute,
  add: AddRoute,
  developer: DeveloperRoute,
  'wish/[id]': WishRoute,
};
