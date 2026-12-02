'use client';

import { Plus } from 'lucide-react';
import { UIEvent, useMemo, useRef, useState } from 'react';
import { NewAdminForm } from '../../../../components/NewAdminForm';
import { Button } from '../../../../components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '../../../../components/ui/dialog';
import { PartialAdminAndEmail } from '../../../../types/types';
import { Card, CardContent, CardTitle } from '../../../../components/ui/card';
import { Input } from '../../../../components/ui/input';
import { AdminEmailList } from '../../../../components/AdminEmailList';
import { cn } from 'cn';
import { T, Var, useGT } from 'gt-next';

type OrgMembersProps = React.ComponentProps<typeof Card> & {
  members: PartialAdminAndEmail[];
  title: string;
  addFormOpen: boolean;
  memberType: 'user' | 'admin';

  setAddFormOpen: (open: boolean) => void;
  onAddMember: (email: string) => void;
  onRemoveMember: (userId: string) => void;
  validateNewMember: (email: string) => Promise<true | string>;
};

export function OrgMembers({
  title,
  members,
  addFormOpen,
  memberType,
  setAddFormOpen,
  onAddMember,
  onRemoveMember,
  validateNewMember,
  className,
  ...props
}: OrgMembersProps) {
  const [emailFilter, setEmailFilter] = useState('');
  const [listScroll, setListScroll] = useState(0);
  const gt = useGT();

  const emailListRef = useRef<HTMLDivElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const memberName = memberType === 'admin' ? gt('Admin') : gt('User');
  const atScrollTop = listScroll === 0;
  const atScrollBottom =
    listScroll + (wrapperRef.current?.clientHeight ?? 0) >=
    (emailListRef.current?.scrollHeight ?? 0);

  const filteredMembers = useMemo(() => {
    return members.filter((admin) =>
      emailFilter.trim().length > 0 ? admin.email.includes(emailFilter.trim()) : true
    );
  }, [members, emailFilter]);

  function onScroll(e: UIEvent<HTMLDivElement>) {
    setListScroll(e.currentTarget.scrollTop);
  }

  return (
    <Card
      className={cn(
        className,
        'w-full h-fit pb-0',
        !atScrollBottom && 'shadow-[inset_0_-8px_6px_-6px_rgba(0,0,0,0.2)]'
      )}
      {...props}
    >
      <CardContent className="flex flex-col gap-4">
        <div className="flex justify-between gap-4 items-center flex-wrap">
          <CardTitle>{title}</CardTitle>
          <div className="flex gap-4 flex-wrap">
            <Input
              value={emailFilter}
              onChange={(e) => setEmailFilter(e.target.value)}
              placeholder={gt('Filter email')}
              className="max-w-xs flex-1"
            />
            <Dialog open={addFormOpen} onOpenChange={setAddFormOpen}>
              <DialogTrigger
                render={
                  <Button>
                    <Plus />
                    <T>
                      Add <Var>{memberName}</Var>
                    </T>
                  </Button>
                }
              />
              <DialogContent className="max-w-md! w-md!" showCloseButton={false}>
                <DialogHeader>
                  <DialogTitle>
                    <T>
                      Enter email of new{' '}
                      <span className="text-primary font-bold">
                        Org <Var>{memberName}</Var>
                      </span>
                    </T>
                  </DialogTitle>
                </DialogHeader>
                <NewAdminForm
                  onCancel={() => setAddFormOpen(false)}
                  onSubmit={onAddMember}
                  externalValidator={validateNewMember}
                />
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </CardContent>

      <div
        className={cn(
          'max-h-120 overflow-y-scroll inset-shadow-black p-4 pt-0 duration-150',
          !atScrollTop && 'shadow-[inset_0_8px_6px_-6px_rgba(0,0,0,0.2)]'
        )}
        onScroll={onScroll}
        ref={wrapperRef}
      >
        <AdminEmailList
          ref={emailListRef}
          userEmail=""
          admins={filteredMembers}
          actionRender={(member) => (
            <Dialog>
              <DialogTrigger
                render={
                  <Button variant="destructive" size="sm">
                    <T>Remove</T>
                  </Button>
                }
              />
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>
                    <T>Remove member?</T>
                  </DialogTitle>
                  <DialogDescription>
                    <T>
                      This will remove <Var>{member.email}</Var> from the organization.
                    </T>
                  </DialogDescription>
                </DialogHeader>
                <div className="flex gap-4 w-full">
                  <DialogClose
                    render={
                      <Button variant="outline" className="flex-1">
                        <T>Cancel</T>
                      </Button>
                    }
                  />
                  <DialogClose
                    render={
                      <Button
                        className="flex-1"
                        variant="destructive"
                        onClick={() => onRemoveMember(member.userId)}
                      >
                        <T>Yes</T>
                      </Button>
                    }
                  />
                </div>
              </DialogContent>
            </Dialog>
          )}
        />
      </div>
    </Card>
  );
}
