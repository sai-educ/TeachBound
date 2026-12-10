// src/hooks/useListeners.js
//
// A way for something that lives in refs to tell interested components it has
// changed, without holding it in React state. Canvas keeps its view in a ref so
// that panning and zooming never re-render the board; a readout that needs to
// follow the view subscribes here and re-reads the ref when it is told to.
// The pair fits React's useSyncExternalStore.

import { useCallback, useRef } from 'react';

/** Returns `[subscribe, notify]`. Both keep the same identity for the component's life. */
const useListeners = () => {
  const listenersRef = useRef(new Set());

  const subscribe = useCallback((listener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const notify = useCallback(() => {
    listenersRef.current.forEach((listener) => listener());
  }, []);

  return [subscribe, notify];
};

export default useListeners;
