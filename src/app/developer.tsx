import { Redirect } from 'expo-router';

type Screens = typeof import('@/components/developer/DeveloperScreen');

// Every building block on one screen. Long-press the name on the start screen to open it.
export default function DeveloperRoute() {
  // Required inside the `if`: a release build drops the block, and the screen with it.
  if (__DEV__) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { DeveloperScreen }: Screens = require('@/components/developer/DeveloperScreen');
    return <DeveloperScreen />;
  }

  return <Redirect href="/" />;
}
