'use client';

import { useElementSize, useLocalStorage } from '@mantine/hooks';
import { OrgItemCalendarSummary } from '../../../../components/Calendar';
import { Tab, TabContent, TabGroup, Tabs } from '../../../../components/Tabs';
import { Org } from '../../../../types/types';
import { ItemsManager } from './ItemsManager.tsx';
import { Button } from '../../../../components/ui/button';
import { Plus } from 'lucide-react';
import { cn } from 'cn';
import { useId, useMemo, useRef } from 'react';
import { ReservationRequestCard } from './ReservationRequestPreview';
import { useItemsFor } from '../../../../hooks/use-items-for';
import { useReservationCrudForOrg } from '../../../../hooks/use-reservation-crud';
import { useRequests } from '../../../../hooks/use-requests';
import { T } from 'gt-next';
import { usePushStream } from '../../../../hooks/use-push-stream';

type SuperAdminTabGroupProps = {
  org: Org;
};

export function CalendarAndItemsTabGroup({ org }: SuperAdminTabGroupProps) {
  const requests = useRequests();
  const { accept, setCanceled, fetchReservationsBetweenDates } = useReservationCrudForOrg(org.id);
  const { items } = useItemsFor(org.id);
  const itemNames = useMemo(
    () => new Map(items.map((item) => [item.id, item.name] as const)),
    [items]
  );
  const calendarId = useId();
  const visibleRangeRef = useRef<{ start: Date; end: Date } | null>(null);

  usePushStream([`org:${org.id}`, 'orgs'], () => {
    const range = visibleRangeRef.current;
    if (range !== null) fetchReservationsBetweenDates(range.start, range.end);
  });

  const [tab, setTab] = useLocalStorage<string | null>({
    key: `calendar-and-items-tab-group-${org.path}-state`,
    defaultValue: null
  });
  const { ref: tabRef, width: tabWidth } = useElementSize();

  return (
    <div className="relative flex flex-col gap-4 h-full">
      <Tabs onTabChange={setTab} tab={tab}>
        <TabGroup className="absolute" ref={tabRef}>
          <Tab value="calendar">
            <T>Calendar</T>
          </Tab>
          <Tab value="items">
            <T>Items</T>
          </Tab>
          <Tab value="reservation-requests" className="flex gap-2 items-center">
            <T>Reservation Requests</T>{' '}
            <div
              className={cn(
                'text-[0.7rem] w-4 h-4 flex items-center justify-center rounded-full',
                requests.length > 0 ? 'bg-primary text-white' : 'bg-secondary'
              )}
            >
              {requests.length}
            </div>
          </Tab>
        </TabGroup>
        <TabContent tab="calendar">
          <div className="h-8 shrink-0" />
          <OrgItemCalendarSummary
            className="h-full min-h-140"
            org={org}
            visibleRangeRef={visibleRangeRef}
          />
        </TabContent>
        <TabContent tab="items">
          <ItemsManager
            org={org}
            customActionBarRenderFn={(createItem) => (
              <div className="flex justify-between flex-wrap gap-4 w-full">
                <div style={{ minWidth: `${tabWidth}px` }} className="h-8" />
                <Button onClick={createItem}>
                  <T>Create Item</T> <Plus />
                </Button>
              </div>
            )}
          />
        </TabContent>
        <TabContent tab="reservation-requests">
          <div className="h-8 shrink-0" />
          {requests.length === 0 && (
            <div className="w-full text-center text-muted-foreground pt-8">
              <T>No reservation requests yet</T>
            </div>
          )}
          {requests.map((req, index) => (
            <ReservationRequestCard
              req={req}
              org={org}
              itemName={itemNames.get(req.itemId)}
              key={`reservation-request-${index}-${calendarId}`}
              onAccept={() => accept(req.itemId, req.id)}
              onReject={() => setCanceled(req)}
            />
          ))}
        </TabContent>
      </Tabs>
    </div>
  );
}
