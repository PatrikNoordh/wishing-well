// A read that stops being answered when the test says so.

type Api = Record<string, (...args: never[]) => Promise<unknown>>;

/**
 * Call it before the screen renders, as some queries keep the function they were given. Every
 * call goes through until the returned function is called, and none is answered after that.
 */
export function canStopAnswering(module: object, name: string) {
  const api = module as Api;
  const real = api[name];
  let answering = true;
  jest
    .spyOn(api, name)
    .mockImplementation((...args) => (answering ? real(...args) : new Promise<never>(() => {})));
  return () => {
    answering = false;
  };
}
