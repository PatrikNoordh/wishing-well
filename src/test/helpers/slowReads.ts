// A read that is slow in each direction: when the server answers it and when the answer arrives
// are chosen by the test.

type Api = Record<string, (...args: never[]) => Promise<unknown>>;

/**
 * Holds the next call of a function in src/lib/api/. `answer` lets the server answer it from
 * what it holds now, and `arrive` hands that answer to the app. Later calls go straight through.
 * Install it before the screen renders, as some queries keep the function they were given.
 */
export function holdNextRead(module: object, name: string) {
  const api = module as Api;
  const real = api[name];
  let holding = true;
  let failing: Error | undefined;
  let serve: (() => Promise<unknown>) | undefined;
  let answered: Promise<unknown> | undefined;
  let deliver: () => void = () => {};

  const spy = jest.spyOn(api, name).mockImplementation(((...args: never[]) => {
    if (!holding) return failing ? Promise.reject(failing) : real(...args);
    holding = false;
    serve = () => real(...args);
    return new Promise((resolve, reject) => {
      deliver = () => void answered?.then(resolve, reject);
    });
  }) as never);

  /** Holds one more call, once the last held one has arrived. */
  const holdAgain = () => {
    holding = true;
    serve = undefined;
    answered = undefined;
  };

  const answer = () => {
    if (!serve) throw new Error(`${name} has not been called`);
    answered ??= serve();
    answered.catch(() => {});
  };

  return {
    calls: () => spy.mock.calls.length,
    holdAgain,
    /** Every call that is not held fails with `error` from now on. Without one, none does. */
    fail: (error?: Error) => {
      failing = error;
    },
    started: () => serve !== undefined,
    answer,
    arrive: () => {
      answer();
      deliver();
    },
  };
}
