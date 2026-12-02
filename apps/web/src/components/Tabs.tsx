'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useTabs } from '../hooks/use-tabs';
import { TabsContextProvider } from '../providers/TabsProvider';
import { cn } from 'cn';
import { useElementSize } from '@mantine/hooks';

type TabsProps = {
  children: React.ReactNode;
  onTabChange?: (tab: string) => void;
  tab?: string | null;
};

export function Tabs(props: TabsProps) {
  return <TabsContextProvider {...props} />;
}

type TabContentProps = {
  tab: string;
  children: React.ReactNode;
};

export function TabContent({ tab, children }: TabContentProps) {
  const { active } = useTabs();
  return <>{active === tab ? children : null}</>;
}

type TabGroupProps = React.ComponentProps<'div'> & {
  children: React.ReactNode;
};

export function TabGroup({ children, className, ref, ...others }: TabGroupProps) {
  const { styles, shouldAnimate, active, setStyles } = useTabs();
  const { ref: rowSizeRef, width: rowWidth } = useElementSize<HTMLDivElement>();
  const rowRef = useRef<HTMLDivElement | null>(null);

  const setRowRef = useCallback(
    (el: HTMLDivElement | null) => {
      rowRef.current = el;
      rowSizeRef(el);
    },
    [rowSizeRef]
  );

  useEffect(() => {
    const row = rowRef.current;
    if (row === null || active === null || rowWidth <= 0) return;

    const button = row.querySelector<HTMLButtonElement>(`[data-tab-value="${active}"]`);
    if (button === null) return;

    setStyles({ left: button.offsetLeft, width: button.getBoundingClientRect().width });
  }, [active, rowWidth, setStyles]);

  function computeStyles() {
    if (!styles) return {};
    return {
      left: `${styles.left}px`,
      width: `${styles.width}px`
    };
  }

  return (
    <div
      className={cn(className, 'p-0.75 dark:bg-card bg-zinc-100 w-fit rounded-lg')}
      {...others}
      ref={ref}
    >
      <div ref={setRowRef} className="flex relative gap-2 w-fit">
        {children}
        <div
          className={cn(
            'absolute z-10 dark:bg-zinc-600 bg-white h-full rounded-md shadow-md',
            shouldAnimate && 'duration-150'
          )}
          style={computeStyles()}
        />
      </div>
    </div>
  );
}

type TabProps = React.ComponentProps<'button'> & {
  value: string;
};

export function Tab({ value, className, ...props }: TabProps) {
  const { addTab, active, setActive } = useTabs();

  useEffect(() => {
    addTab(value);
  }, []);

  function handleClick(el: HTMLButtonElement) {
    setActive(value, { left: el.offsetLeft, width: el.getBoundingClientRect().width });
  }

  return (
    <button
      className={cn(
        'z-20 px-2 py-0.5 cursor-pointer text-foreground hover:text-foreground duration-150 whitespace-nowrap',
        active !== value && 'text-muted-foreground',
        className
      )}
      onClick={(e) => handleClick(e.currentTarget)}
      {...props}
      data-tab-value={value}
      type="button"
    />
  );
}
