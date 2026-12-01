import { useOrgMembers } from '../stores/org-members';
import { PartialAdminAndEmail } from '../types/types';

type MemberList = PartialAdminAndEmail[];
type MemberListUpdater = MemberList | ((members: MemberList) => MemberList);

export function useOrgMembersFor(orgId: number) {
  const adminMembers = useOrgMembers((state) => state.adminMembers[orgId]) ?? [];
  const userMembers = useOrgMembers((state) => state.userMembers[orgId]) ?? [];
  const setAdminMembersFor = useOrgMembers((state) => state.setAdminMembersFor);
  const setUserMembersFor = useOrgMembers((state) => state.setUserMembersFor);

  function setAdminMembers(updater: MemberListUpdater) {
    setAdminMembersFor(orgId, updater);
  }

  function setUserMembers(updater: MemberListUpdater) {
    setUserMembersFor(orgId, updater);
  }

  return { adminMembers, userMembers, setAdminMembers, setUserMembers };
}
