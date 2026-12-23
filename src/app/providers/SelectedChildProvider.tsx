import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { listChildren } from '@/database/repositories/children.repo';
import type { Child } from '@/types/domain';

interface SelectedChildContextValue {
  children: Child[];
  selectedChild?: Child;
  selectedChildId: string;
  setSelectedChildId: (id: string) => void;
}

const STORAGE_KEY = 'childcare.selectedChildId';
const SelectedChildContext = createContext<SelectedChildContextValue | undefined>(undefined);

function readStoredId(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

function persistId(id: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // UI preference persistence is best-effort.
  }
}

export function SelectedChildProvider({ children: content }: { children: ReactNode }) {
  const activeChildren =
    useLiveQuery(() => listChildren(false), [], [] as Child[]) ?? ([] as Child[]);
  const [storedId, setStoredId] = useState<string>(readStoredId);

  const selectedChild =
    activeChildren.find((child) => child.id === storedId) ?? activeChildren[0];
  const selectedChildId = selectedChild?.id ?? '';

  useEffect(() => {
    if (selectedChild && selectedChild.id !== storedId) {
      persistId(selectedChild.id);
    }
  }, [selectedChild, storedId]);

  const setSelectedChildId = useCallback((id: string) => {
    setStoredId(id);
    persistId(id);
  }, []);

  const value = useMemo(
    () => ({
      children: activeChildren,
      selectedChild,
      selectedChildId,
      setSelectedChildId,
    }),
    [activeChildren, selectedChild, selectedChildId, setSelectedChildId],
  );

  return (
    <SelectedChildContext.Provider value={value}>{content}</SelectedChildContext.Provider>
  );
}

export function useSelectedChild(): SelectedChildContextValue {
  const context = useContext(SelectedChildContext);
  if (!context) throw new Error('useSelectedChild must be used inside SelectedChildProvider');
  return context;
}
