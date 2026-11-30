import { Plus } from 'lucide-react';
import { CreateOrgForm } from './Orgs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog';
import { useState } from 'react';
import { PartialOrg } from '../types/types';
import { Button } from './ui/button';
import { useGT } from 'gt-next';

type CreateOrgButtonProps = Omit<React.ComponentProps<typeof Button>, 'children'> & {
  onCreate: (org: PartialOrg) => void;
};

export function CreateOrgButton({ onCreate, ...props }: CreateOrgButtonProps) {
  const [createOrgOpen, setCreateOrgOpen] = useState(false);
  const gt = useGT();

  return (
    <Dialog open={createOrgOpen} onOpenChange={setCreateOrgOpen}>
      <DialogTrigger
        suppressHydrationWarning
        render={
          <Button {...props}>
            <Plus /> {gt('Create Org')}
          </Button>
        }
      />
      <DialogContent className="max-w-md!">
        <DialogHeader>
          <DialogTitle>{gt('Create organization')}</DialogTitle>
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
