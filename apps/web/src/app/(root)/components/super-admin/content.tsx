'use client';

import { Check, Pencil } from 'lucide-react';
import { Button } from '../../../../components/ui/button';
import { useState } from 'react';
import { CreateOrgButton } from '../../../../components/CreateOrgButton';
import { Orgs } from '../../../../components/Orgs';
import { useOrgCrud } from '../../../../hooks/use-org-crud';
import { T, useGT } from 'gt-next';
import { Input } from '../../../../components/ui/input';

export function SuperAdminContent() {
  const [editing, setEditing] = useState(false);
  const { createOrg, setOrgPositions, updateOrg, deleteOrg } = useOrgCrud();
  const gt = useGT();
  const [nameFilter, setNameFilter] = useState('');

  return (
    <div className="h-full flex flex-col gap-8">
      <div className="flex justify-between gap-4 p-3 rounded-md border flex-wrap">
        <CreateOrgButton onCreate={createOrg} />
        {editing ? (
          <Button variant="outline" onClick={() => setEditing(false)}>
            <Check /> <T>Done</T>
          </Button>
        ) : (
          <div className="flex gap-4">
            <Input
              value={nameFilter}
              onChange={(e) => setNameFilter(e.target.value)}
              placeholder={gt('Filter email')}
              className="max-w-xs flex-1"
            />
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil /> <T>Edit orgs</T>
            </Button>
          </div>
        )}
      </div>
      <Orgs
        nameFilter={nameFilter}
        managing={editing}
        onUpdate={updateOrg}
        onDelete={deleteOrg}
        onReorder={setOrgPositions}
      />
    </div>
  );
}
