import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { NewAdminForm } from '../../../../components/NewAdminForm';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '../../../../components/ui/dialog';
import { toast } from '../../../../components/ui/toast';
import { IdServerErrorRes, PartialAdminAndEmail, ServerErrorRes } from '../../../../types/types';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { authClient } from '../../../../client/auth-client';
import { AdminEmailList } from '../../../../components/AdminEmailList';
import { T, Var, useGT } from 'gt-next';

type AdminManageProps = {
  admins: PartialAdminAndEmail[];
  setAdmins: (
    admins: PartialAdminAndEmail[] | ((prev: PartialAdminAndEmail[]) => PartialAdminAndEmail[])
  ) => void;

  adminType: 'super' | 'regular';
  tabWidth: number;

  validateFn: (email: string) => Promise<true | string>;
  actionFn: (userId: string) => Promise<ServerErrorRes>;
  revokeFn: (userId: string) => Promise<ServerErrorRes>;
  addAdminFn: (email: string) => Promise<IdServerErrorRes>;

  onActionComplete: (admin: PartialAdminAndEmail) => void;
};

export function AdminManage({
  admins,
  adminType,
  tabWidth,
  setAdmins,
  actionFn,
  validateFn,
  revokeFn,
  addAdminFn,
  onActionComplete
}: AdminManageProps) {
  const session = authClient.useSession();
  const [adminOpen, setAdminOpen] = useState(false);
  const [emailFilter, setEmailFilter] = useState('');
  const gt = useGT();

  const filteredAdmins = useMemo(() => {
    return admins.filter((admin) =>
      emailFilter.trim().length > 0 ? admin.email.includes(emailFilter.trim()) : true
    );
  }, [admins, emailFilter]);

  async function handleAddAdmin(email: string) {
    setAdmins((prev) => [{ email, userId: '' }, ...prev]);
    setAdminOpen(false);

    const result = await addAdminFn(email);
    if (result.status === 'error') {
      setAdmins((prev) => prev.filter((item) => item.email !== email));

      if (result.error !== undefined) {
        toast.add({
          type: 'error',
          title: result.error
        });
      }
    } else {
      setAdmins((prev) =>
        prev.map((item) => (item.email === email ? { ...item, user_id: result.body.userId } : item))
      );
      toast.add({
        type: 'success',
        title: gt('Admin added successfully')
      });
    }
  }

  async function handleRevokeEmail(userId: string) {
    let before = [...admins];
    setAdmins((prev) => prev.filter((admin) => admin.userId !== userId));

    const result = await revokeFn(userId);
    if (result.status === 'error') {
      setAdmins(before);

      if (result.error !== undefined) {
        toast.add({
          type: 'error',
          title: result.error
        });
      }
    } else {
      toast.add({
        type: 'success',
        title: gt('Admin revoked successfully')
      });
    }
  }

  async function handleAction(userId: string) {
    let before = [...admins];
    const actionTarget = admins.find((item) => item.userId === userId);
    setAdmins((prev) => prev.filter((admin) => admin.userId !== userId));

    const result = await actionFn(userId);
    if (result.status === 'error') {
      setAdmins(before);

      if (result.error !== undefined) {
        toast.add({
          type: 'error',
          title: result.error
        });
      }
    } else if (actionTarget) {
      onActionComplete(actionTarget);
      toast.add({
        type: 'success',
        title: gt('Admin {action} successfully', {
          action: adminType === 'regular' ? gt('promoted') : gt('demoted')
        })
      });
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex-1 flex gap-4 flex-wrap">
        <div className="h-9" style={{ minWidth: `${tabWidth}px` }} />
        <div className="flex-1 flex gap-4 justify-end">
          <Input
            className="max-w-2xs min-w-20"
            placeholder={gt('Filter email')}
            value={emailFilter}
            onChange={(e) => setEmailFilter(e.target.value)}
          />
          <Dialog open={adminOpen} onOpenChange={setAdminOpen}>
            <DialogTrigger
              render={
                <Button>
                  {gt('Add {type}', {
                    type: adminType === 'super' ? gt('super admin') : gt('admin')
                  })}{' '}
                  <Plus />
                </Button>
              }
            />
            <DialogContent className="max-w-md! w-md!" showCloseButton={false}>
              <DialogHeader>
                <DialogTitle>
                  <T>
                    Enter email of new{' '}
                    <span className="text-primary font-bold">
                      <Var>{adminType === 'super' ? gt('super admin') : gt('admin')}</Var>
                    </span>
                  </T>
                </DialogTitle>
              </DialogHeader>
              <NewAdminForm
                onCancel={() => setAdminOpen(false)}
                onSubmit={handleAddAdmin}
                externalValidator={validateFn}
              />
            </DialogContent>
          </Dialog>
        </div>
      </div>
      {filteredAdmins.length === 0 && (
        <div className="w-full text-center text-muted-foreground pt-4">{gt('No items')}</div>
      )}
      {filteredAdmins.length > 0 && (
        <AdminEmailList
          userEmail={session.data?.user.email ?? null}
          admins={filteredAdmins}
          actionRender={({ email, userId }) => (
            <>
              <Dialog>
                <DialogTrigger
                  render={
                    <Button variant="outline" size="sm" disabled={session.isPending}>
                      {adminType === 'regular' ? gt('Promote') : gt('Demote')}
                    </Button>
                  }
                />
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{gt('Are you sure?')}</DialogTitle>
                    <DialogDescription>
                      {adminType === 'regular'
                        ? gt('This action will grant super admin privileges to {email}', {
                            email
                          })
                        : gt('This action will remove super admin privileges from {email}', {
                            email
                          })}
                    </DialogDescription>
                  </DialogHeader>
                  <div className="flex gap-4 w-full">
                    <DialogClose
                      render={
                        <Button variant="outline" className="flex-1">
                          {gt('Cancel')}
                        </Button>
                      }
                    />
                    <DialogClose
                      render={
                        <Button className="flex-1" onClick={() => handleAction(userId)}>
                          {gt('Yes')}
                        </Button>
                      }
                    />
                  </div>
                </DialogContent>
              </Dialog>
              <Dialog>
                <DialogTrigger
                  render={
                    <Button variant="destructive" size="sm" disabled={session.isPending}>
                      {gt('Revoke')}
                    </Button>
                  }
                />
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{gt('Are you sure?')}</DialogTitle>
                    <DialogDescription>{gt('This action is not reversible')}</DialogDescription>
                  </DialogHeader>
                  <div className="flex gap-4 w-full">
                    <DialogClose
                      render={
                        <Button variant="outline" className="flex-1">
                          {gt('Cancel')}
                        </Button>
                      }
                    />
                    <DialogClose
                      render={
                        <Button className="flex-1" onClick={() => handleRevokeEmail(userId)}>
                          {gt('Yes')}
                        </Button>
                      }
                    />
                  </div>
                </DialogContent>
              </Dialog>
            </>
          )}
        />
      )}
    </div>
  );
}
