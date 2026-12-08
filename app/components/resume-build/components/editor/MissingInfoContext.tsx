"use client";

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { MissingInfoIssue } from '@/lib/resume/missingInfo';

type MissingInfoContextValue = {
  enabled: boolean;
  byFieldKey: ReadonlyMap<string, MissingInfoIssue>;
  onInspect: (issue: MissingInfoIssue, element: HTMLElement) => void;
  onLeave: (fieldKey: string) => void;
};

const EMPTY_MAP: ReadonlyMap<string, MissingInfoIssue> = new Map();

const MissingInfoContext = createContext<MissingInfoContextValue>({
  enabled: false,
  byFieldKey: EMPTY_MAP,
  onInspect: () => {},
  onLeave: () => {},
});

type MissingInfoProviderProps = {
  enabled: boolean;
  issues: readonly MissingInfoIssue[];
  onInspect: (issue: MissingInfoIssue, element: HTMLElement) => void;
  onLeave: (fieldKey: string) => void;
  children: ReactNode;
};

export function MissingInfoProvider({
  enabled,
  issues,
  onInspect,
  onLeave,
  children,
}: MissingInfoProviderProps) {
  const byFieldKey = useMemo(() => {
    const map = new Map<string, MissingInfoIssue>();
    for (const issue of issues) {
      map.set(issue.fieldKey, issue);
    }
    return map;
  }, [issues]);

  const value = useMemo(
    () => ({ enabled, byFieldKey, onInspect, onLeave }),
    [enabled, byFieldKey, onInspect, onLeave],
  );

  return <MissingInfoContext.Provider value={value}>{children}</MissingInfoContext.Provider>;
}

export function useMissingInfoField(fieldKey?: string) {
  const { enabled, byFieldKey, onInspect, onLeave } = useContext(MissingInfoContext);
  const issue = enabled && fieldKey ? (byFieldKey.get(fieldKey) ?? null) : null;
  return { issue, onInspect, onLeave };
}
