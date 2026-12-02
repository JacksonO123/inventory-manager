'use client';

import { useEffect } from 'react';
import { useOrgMembers } from '../org-members';
import { PartialAdminAndEmail } from '../../types/types';

type InitOrgMembersProps = {
  orgId: number;
  adminMembers: PartialAdminAndEmail[];
  userMembers: PartialAdminAndEmail[];
};

export function InitOrgMembers({ orgId, adminMembers, userMembers }: InitOrgMembersProps) {
  const { setAdminMembersFor, setUserMembersFor } = useOrgMembers();

  useEffect(() => {
    setAdminMembersFor(orgId, adminMembers);
    setUserMembersFor(orgId, userMembers);
  }, []);

  return null;
}
