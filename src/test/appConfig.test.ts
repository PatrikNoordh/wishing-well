import swedishSystemTexts from '@/locales/native/sv.json';

// Typed by hand: the app has no Node types. Jest runs from the repo root.
const { execFileSync } = jest.requireActual<{
  execFileSync: (
    file: string,
    args: string[],
    options: { encoding: 'utf8'; stdio: ['ignore', 'pipe', 'ignore'] },
  ) => string;
}>('child_process');

type AndroidPermission = { $: { 'android:name': string; 'tools:node'?: string } };
type NativeConfig = {
  ios: { infoPlist: Record<string, unknown> };
  _internal: {
    modResults: {
      android: { manifest: { manifest: { 'uses-permission': AndroidPermission[] } } };
    };
  };
};

const CONFIG_TIMEOUT_MS = 60_000;

/** The native config Expo generates from app.json and every installed package's config plugin. */
function readNativeConfig(): NativeConfig {
  const output = execFileSync(
    'node_modules/.bin/expo',
    ['config', '--type', 'introspect', '--json'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
  );
  return JSON.parse(output);
}

describe('the permissions in app.json', () => {
  let config: NativeConfig;

  beforeAll(() => {
    config = readNativeConfig();
  }, CONFIG_TIMEOUT_MS);

  // CAMERA is missing here because expo-image-picker declares it in its own manifest, which Gradle
  // merges in when the app is built. WRITE_EXTERNAL_STORAGE stays: the picker refuses to open the
  // camera without it on Android 9 and older.
  it('asks Android only for what the app uses', () => {
    const permissions = config._internal.modResults.android.manifest.manifest['uses-permission'];
    const names = (blocked: boolean) =>
      permissions
        .filter(({ $ }) => ($['tools:node'] === 'remove') === blocked)
        .map(({ $ }) => $['android:name'].replace('android.permission.', ''))
        .sort();

    expect(names(false)).toEqual(['INTERNET', 'WRITE_EXTERNAL_STORAGE']);
    expect(names(true)).toEqual([
      'READ_EXTERNAL_STORAGE',
      'RECORD_AUDIO',
      'SYSTEM_ALERT_WINDOW',
      'VIBRATE',
    ]);
  });

  // expo-dev-launcher adds the local network text, to find Metro from a development build. Its
  // build script takes it out of a release build.
  it('asks iOS only for the camera and the photos, each with a Swedish text', () => {
    const usageKeys = Object.keys(config.ios.infoPlist)
      .filter((key) => key.endsWith('UsageDescription'))
      .filter((key) => key !== 'NSLocalNetworkUsageDescription')
      .sort();

    expect(usageKeys).toEqual(['NSCameraUsageDescription', 'NSPhotoLibraryUsageDescription']);
    expect(Object.keys(swedishSystemTexts.ios).sort()).toEqual(usageKeys);
  });

  it("keeps the app's own permission texts", () => {
    expect(config.ios.infoPlist.NSCameraUsageDescription).toMatch(/^Wishing Well /);
    expect(config.ios.infoPlist.NSPhotoLibraryUsageDescription).toMatch(/^Wishing Well /);
  });
});
