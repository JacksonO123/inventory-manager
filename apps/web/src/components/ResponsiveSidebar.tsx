'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Menu } from 'lucide-react';
import { useGT } from 'gt-next';
import { cn } from 'cn';
import { Button } from './ui/button';
import { useMediaQuery } from '../hooks/use-media-query';
import { sidebarToggleContext } from '../contexts/sidebar-toggle-context';

type ResponsiveSidebarProps = {
  sidebar: React.ReactNode;
  children: React.ReactNode;
};

export function ResponsiveSidebar({ sidebar, children }: ResponsiveSidebarProps) {
  const gt = useGT();
  const isMobile = useMediaQuery('(max-width: 767px)');
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!isMobile) {
      setOpen(false);
    }
  }, [isMobile]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!isMobile) {
    return (
      <div className="flex-1 min-h-0 flex relative">
        {sidebar}
        {children}
      </div>
    );
  }

  const toggleButton = (
    <Button
      variant="ghost"
      size="icon"
      aria-label={gt('Toggle sidebar')}
      aria-expanded={open}
      onClick={() => setOpen((prev) => !prev)}
    >
      <Menu />
    </Button>
  );

  return (
    <div className="flex-1 min-h-0 flex relative">
      {open && (
        <div
          className="absolute inset-0 z-30 bg-black/50"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      <Button
        variant="ghost"
        size="icon"
        aria-label={gt('Toggle sidebar')}
        aria-expanded={open}
        inert={open}
        onClick={() => setOpen(true)}
        className="absolute top-3 left-3 z-40"
      >
        <Menu />
      </Button>

      <sidebarToggleContext.Provider value={{ toggle: toggleButton }}>
        <div
          inert={!open}
          aria-hidden={!open}
          className={cn(
            'absolute inset-y-0 left-0 z-50 w-72 bg-background shadow-lg',
            'transition-transform duration-200 ease-in-out',
            open ? 'translate-x-0' : '-translate-x-full'
          )}
        >
          {sidebar}
        </div>
      </sidebarToggleContext.Provider>

      {children}
    </div>
  );
}
