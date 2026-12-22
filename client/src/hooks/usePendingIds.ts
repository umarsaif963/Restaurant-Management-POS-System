import { useCallback, useRef, useState } from 'react';

/**
 * Tracks a loading flag per item id. Each item can be updated on its own
 * without disabling unrelated items on the same screen.
 *
 * `start(id)` returns false when that id is already pending, which blocks
 * duplicate submissions for the same item.
 */
export function usePendingIds() {
  const [pending, setPending] = useState<ReadonlySet<string>>(() => new Set());
  const pendingRef = useRef<Set<string>>(new Set());

  const start = useCallback((id: string): boolean => {
    if (pendingRef.current.has(id)) {
      return false;
    }
    pendingRef.current.add(id);
    setPending(new Set(pendingRef.current));
    return true;
  }, []);

  const stop = useCallback((id: string) => {
    if (!pendingRef.current.delete(id)) {
      return;
    }
    setPending(new Set(pendingRef.current));
  }, []);

  return { pending, start, stop };
}
