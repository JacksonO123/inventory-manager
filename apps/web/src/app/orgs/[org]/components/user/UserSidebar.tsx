import { OrgSidebar } from '../../../../../components/OrgSidebar';

type SidebarProps = {
  current: string;
};

/** Read-only org list: no create, edit or delete callbacks are passed */
export function UserSidebar({ current }: SidebarProps) {
  return <OrgSidebar current={current} />;
}
