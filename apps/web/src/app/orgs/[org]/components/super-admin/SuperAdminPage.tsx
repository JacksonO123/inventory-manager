import { Separator } from '../../../../../components/ui/separator';
import { OrgBreadcrumb } from '../../../../../components/OrgBreadcrumb';
import { tsrFactory } from '../../../../../server/tsr-factory';
import { Org, ReservationWithOptionalBorrowerDetails } from '../../../../../types/types';
import { OrgMemberHandler } from '../OrgMemberHandler';
import { CalendarAndItemsTabGroup } from '../CalendarAndItemsTabGroup';
import { InitOrgs } from '../../../../../stores/client-helpers/InitOrgs';
import { InitItems } from '../../../../../stores/client-helpers/InitItems';
import { extractBodyOrDefault, groupItems } from '../../../../../utils/utils';
import { InitReservations } from '../../../../../stores/client-helpers/InitReservations';
import { InitOrgMembers } from '../../../../../stores/client-helpers/InitOrgMembers';

type SuperAdminPageProps = {
  org: Org;
};

export const dynamic = 'force-dynamic';

export async function SuperAdminPage({ org }: SuperAdminPageProps) {
  const dayStart = new Date();
  dayStart.setHours(0, 0, 0, 0);

  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayStart.getDate() + 1);

  const tsr = await tsrFactory();
  const [userMembersRes, adminMembersRes, itemsRes, orgsRes, reservationsReq] = await Promise.all([
    tsr.organizations.getUserMembers.query({
      params: { orgPath: org.path }
    }),
    tsr.organizations.getAdminMembers.query({
      params: { orgPath: org.path }
    }),
    tsr.item.getAll.query(),
    tsr.organizations.getAll.query(),
    tsr.reservation.getWithOrgPath.query({ params: { orgPath: org.path } })
  ]);

  const adminMembers = extractBodyOrDefault(adminMembersRes, []);
  const userMembers = extractBodyOrDefault(userMembersRes, []);
  const items = extractBodyOrDefault(itemsRes, []);
  const orgs = extractBodyOrDefault(orgsRes, []);
  const requests = extractBodyOrDefault(reservationsReq, []);

  const groupedItems = groupItems(items);
  const groupedRequests = requests.reduce(
    (acc, curr) => {
      const arr = acc[curr.itemId] ?? [];
      arr.push(curr);
      acc[curr.itemId] = arr;
      return acc;
    },
    {} as Record<number, ReservationWithOptionalBorrowerDetails[]>
  );

  return (
    <div className="flex flex-col gap-4 h-full">
      <InitOrgs orgs={orgs} />
      <InitItems items={groupedItems} source="all" />
      <InitReservations reservations={groupedRequests} />
      <InitOrgMembers orgId={org.id} adminMembers={adminMembers} userMembers={userMembers} />

      <OrgBreadcrumb org={org} />
      <h1 className="text-3xl font-medium">{org.name}</h1>
      <OrgMemberHandler org={org} />
      <Separator className="h-px" />
      <CalendarAndItemsTabGroup org={org} />
    </div>
  );
}
