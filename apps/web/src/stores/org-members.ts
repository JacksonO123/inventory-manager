import { create } from 'zustand';
import { PartialAdminAndEmail } from '../types/types';

type OrgMembersState = {
  adminMembers: Record<number, PartialAdminAndEmail[]>;
  userMembers: Record<number, PartialAdminAndEmail[]>;
};

type OrgMembersActions = {
  setAdminMembersFor: (
    orgId: number,
    members: PartialAdminAndEmail[] | ((members: PartialAdminAndEmail[]) => PartialAdminAndEmail[])
  ) => void;
  setUserMembersFor: (
    orgId: number,
    members: PartialAdminAndEmail[] | ((members: PartialAdminAndEmail[]) => PartialAdminAndEmail[])
  ) => void;
};

export const useOrgMembers = create<OrgMembersState & OrgMembersActions>((set) => ({
  adminMembers: {},
  userMembers: {},
  setAdminMembersFor: (orgId, members) =>
    set((state) => ({
      adminMembers: {
        ...state.adminMembers,
        [orgId]:
          typeof members === 'function' ? members(state.adminMembers[orgId] ?? []) : members
      }
    })),
  setUserMembersFor: (orgId, members) =>
    set((state) => ({
      userMembers: {
        ...state.userMembers,
        [orgId]:
          typeof members === 'function' ? members(state.userMembers[orgId] ?? []) : members
      }
    }))
}));
