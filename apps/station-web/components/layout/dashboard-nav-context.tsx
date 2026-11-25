"use client";

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { DashboardNavContext as NavContext } from "@/lib/dashboard-nav";

const DashboardNavContext = createContext<NavContext>({});

type MergeNav = (partial: NavContext) => void;

const DashboardNavMergeContext = createContext<MergeNav | null>(null);

export function useDashboardNavContext() {
  return useContext(DashboardNavContext);
}

export function DashboardNavProvider({
  children,
  initial = {},
}: {
  children: ReactNode;
  initial?: NavContext;
}) {
  const [ctx, setCtx] = useState<NavContext>(initial);

  const merge: MergeNav = useCallback((partial) => {
    setCtx((prev) => ({ ...prev, ...partial }));
  }, []);

  return (
    <DashboardNavMergeContext.Provider value={merge}>
      <DashboardNavContext.Provider value={ctx}>{children}</DashboardNavContext.Provider>
    </DashboardNavMergeContext.Provider>
  );
}

/** Apply org/station nav labels from server layouts (merges into root context). */
export function DashboardNavHydrate({ partial }: { partial: NavContext }) {
  const merge = useContext(DashboardNavMergeContext);

  const partialKey = JSON.stringify(partial);

  useLayoutEffect(() => {
    if (!merge) return;
    merge(partial);
    return () => {
      const cleared = Object.fromEntries(
        Object.keys(partial).map((key) => [key, undefined])
      ) as NavContext;
      merge(cleared);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- partialKey tracks partial content
  }, [merge, partialKey]);

  return null;
}