import { Plus } from 'lucide-react';
import { CreateOrgForm } from './Orgs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog';
import { useState } from 'react';
import { PartialOrg } from '../types/types';
import { Button } from './ui/button';
import { T } from 'gt-next';

type CreateOrgButtonProps = Omit<React.ComponentProps<typeof Button>, 'children'> & {
  onCreate: (org: PartialOrg) => void;
};

export function CreateOrgButton({ onCreate, ...props }: CreateOrgButtonProps) {
  const [createOrgOpen, setCreateOrgOpen] = useState(false);

  return (
    <Dialog open={createOrgOpen} onOpenChange={setCreateOrgOpen}>
      <DialogTrigger
        suppressHydrationWarning
        render={
          <Button {...props}>
            <Plus /> <T>Create Org</T>
          </Button>
        }
      />
      <DialogContent className="max-w-md!">
        <DialogHeader>
          <DialogTitle>
            <T>Create organization</T>
          </DialogTitle>
        </DialogHeader>
        <CreateOrgForm
          onSubmit={(org) => {
            onCreate(org);
            setCreateOrgOpen(false);
          }}
          onCancel={() => setCreateOrgOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
