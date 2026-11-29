'use client';
import {
  createContext,
  useContext,
  useState,
  type Dispatch,
  type SetStateAction,
  type ReactNode,
} from 'react';

type Filters = {
  from: string;
  to: string;
  selectedIds: string[];
  setFrom: Dispatch<SetStateAction<string>>;
  setTo: Dispatch<SetStateAction<string>>;
  setSelectedIds: Dispatch<SetStateAction<string[]>>;
};
const Context = createContext<Filters | null>(null);

// Lives in the shared root layout, so navigation between the root page and
// catch-all module pages cannot silently reset a selected reporting scope.
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [from, setFrom] = useState('2025-04-01');
  const [to, setTo] = useState('2026-03-31');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  return (
    <Context.Provider value={{ from, to, selectedIds, setFrom, setTo, setSelectedIds }}>
      {children}
    </Context.Provider>
  );
}
export function useWorkspaceFilters() {
  const context = useContext(Context);
  if (!context) throw new Error('WorkspaceProvider is required.');
  return context;
}
