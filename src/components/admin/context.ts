import { createContext, useContext } from 'react';
import type { Access } from './control';
export const AccessContext = createContext<{ access: Access; refresh: () => void } | null>(null);
export const useAccess = () => useContext(AccessContext);
