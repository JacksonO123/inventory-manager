'use client';

import { useLocalStorage } from '@mantine/hooks';
import { cn } from 'cn';
import { OrgItemCalendarSummary } from '../../../../../components/Calendar';
import { Tab, TabContent, TabGroup, Tabs } from '../../../../../components/Tabs';
import { authClient } from '../../../../../client/auth-client';
import { useItemsFor } from '../../../../../hooks/use-items-for';
import { useMyReservations } from '../../../../../hooks/use-my-reservations';
import { Org, ReservationWithOptionalBorrowerName } from '../../../../../types/types';
import { Items } from '../Items';
import { MyReservations } from './MyReservations';

type UserTabGroupProps = {
  org: Org;
};

export function UserTabGroup({ org }: UserTabGroupProps) {
  const session = authClient.useSession();
  const userId = session.data?.user.id ?? null;
  const { items } = useItemsFor(org.id);
  const myReservations = useMyReservations(userId);

  const [tab, setTab] = useLocalStorage<string | null>({
    key: `user-tab-group-${org.path}-state`,
    defaultValue: null
  });

  // Members see their own bookings by name and everyone else's only as taken
  function eventTitle(reservation: ReservationWithOptionalBorrowerName) {
    return reservation.borrower === userId ? 'Your reservation' : 'Reserved';
  }

  return (
    <div className="relative flex flex-col gap-4 h-full">
      <Tabs onTabChange={setTab} tab={tab}>
        <TabGroup>
          <Tab value="items">Items</Tab>
          <Tab value="calendar">Calendar</Tab>
          <Tab value="my-reservations" className="flex gap-2 items-center">
            My Reservations{' '}
            <div
              className={cn(
                'text-[0.7rem] w-4 h-4 flex items-center justify-center rounded-full',
                myReservations.length > 0 ? 'bg-primary text-white' : 'bg-secondary'
              )}
            >
              {myReservations.length}
            </div>
          </Tab>
        </TabGroup>
        <TabContent tab="items">
          <p className="text-sm text-muted-foreground">
            Pick an item to see when it is free and reserve it.
          </p>
          <div className="w-full flex justify-center">
            <Items items={items} org={org} />
          </div>
        </TabContent>
        <TabContent tab="calendar">
          <OrgItemCalendarSummary className="h-full min-h-140" org={org} eventTitle={eventTitle} />
        </TabContent>
        <TabContent tab="my-reservations">
          <MyReservations org={org} reservations={myReservations} items={items} />
        </TabContent>
      </Tabs>
    </div>
  );
}
