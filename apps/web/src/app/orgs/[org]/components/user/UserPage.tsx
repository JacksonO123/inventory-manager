import { tsrFactory } from '../../../../../server/tsr-factory';
import { InitItems } from '../../../../../stores/client-helpers/InitItems';
import { InitOrgs } from '../../../../../stores/client-helpers/InitOrgs';
import { InitReservations } from '../../../../../stores/client-helpers/InitReservations';
import { Item, Org } from '../../../../../types/types';
import {
  extractBodyOrDefault,
  groupItems,
  groupReservationsByItem
} from '../../../../../utils/utils';
import { UserTabGroup } from './UserTabGroup';
import { OrgBreadcrumb } from '../../../../../components/OrgBreadcrumb';

/** How far back and ahead the initial reservation load reaches, for the My reservations tab */
const PAST_DAYS = 1;
const UPCOMING_DAYS = 90;

type UserPageProps = {
  org: Org;
  /** Every org the user is a member of, with its items (from getInfoForAdmin) */
  memberOrgs: { org: Org; items: Item[] }[];
};

export async function UserPage({ org, memberOrgs }: UserPageProps) {
  const start = new Date();
  start.setDate(start.getDate() - PAST_DAYS);
  start.setHours(0, 0, 0, 0);

  const end = new Date(start);
  end.setDate(end.getDate() + PAST_DAYS + UPCOMING_DAYS);

  // getWithOrgIdBetweenDates is open to org members; getWithOrgPath (used by admins) is not
  const tsr = await tsrFactory();
  const reservationsRes = await tsr.reservation.getWithOrgIdBetweenDates.mutate({
    params: { orgId: org.id },
    body: { start, end }
  });

  const reservations = extractBodyOrDefault(reservationsRes, []);

  return (
    <div className="flex flex-col gap-4 h-full">
      <InitOrgs orgs={memberOrgs.map((entry) => entry.org)} />
      <InitItems items={groupItems(memberOrgs)} source="member" />
      <InitReservations reservations={groupReservationsByItem(reservations)} />

      <OrgBreadcrumb org={org} />
      <h1 className="text-3xl font-medium">{org.name}</h1>
      {org.description && <p className="text-muted-foreground -mt-2">{org.description}</p>}
      <UserTabGroup org={org} />
    </div>
  );
}
