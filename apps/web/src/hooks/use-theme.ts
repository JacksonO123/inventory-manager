import { useContext } from 'react';
import { themeContext } from '../contexts/theme-context';

export function useTheme() {
  const context = useContext(themeContext);
  if (context === undefined) {
    throw new Error('Expected to be in theme context');
  }
  return context;
}
