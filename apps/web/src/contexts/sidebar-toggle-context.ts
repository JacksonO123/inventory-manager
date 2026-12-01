import { createContext } from 'react';

export type SidebarToggleContextType = {
  toggle?: React.ReactNode;
};

export const sidebarToggleContext = createContext<SidebarToggleContextType>({});
