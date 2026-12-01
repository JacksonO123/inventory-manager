import { useContext } from 'react';
import { sidebarToggleContext } from '../contexts/sidebar-toggle-context';

export function useSidebarToggle() {
  return useContext(sidebarToggleContext);
}
