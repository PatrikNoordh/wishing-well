import { useCallback, useEffect, useRef } from 'react';

/** For something slow: is the component that started it still on the screen? */
export function useIsHere() {
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  return useCallback(() => here.current, []);
}
