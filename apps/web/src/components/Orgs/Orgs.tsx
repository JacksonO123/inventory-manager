'use client';

import { useId, useMemo } from 'react';
import { useGT } from 'gt-next';
import { Org as OrgType } from '../../types/types';
import { Org, OrgProps } from './Org';
import { OrgDragGhost } from './OrgDragGhost';
import { DraggableItems } from '../../components/DraggableItems';
import { useDragging } from '../../hooks/use-dragging';
import { useOrgPositions, useOrgs } from '../../stores/orgs';

type DraggableLinkEntryListProps = {
  managing: boolean;
  nameFilter: string;

  onUpdate: (org: OrgType) => void;
  onDelete: (id: number) => void;
  onReorder: (newPositions: number[]) => void;
};

export function Orgs({
  managing,
  nameFilter,
  onUpdate,
  onDelete,
  onReorder
}: DraggableLinkEntryListProps) {
  const gt = useGT();
  const { orgs } = useOrgs();
  const { positions } = useOrgPositions();

  const dragId = useId();

  const sortedEntries = useMemo(() => {
    const sorted = orgs.sort((a, b) => positions.indexOf(a.id) - positions.indexOf(b.id));
    return nameFilter.trim().length > 0
      ? sorted.filter((item) => item.name.toLowerCase().includes(nameFilter.toLowerCase()))
      : sorted;
  }, [orgs, positions, nameFilter]);

  return (
    <>
      {sortedEntries.length === 0 && (
        <div className="w-full text-center text-muted-foreground pt-8">{gt('No orgs yet')}</div>
      )}
      <DraggableItems
        positions={positions}
        dragGhost={<OrgDragGhost orgs={orgs} />}
        onReorder={onReorder}
      >
        {sortedEntries.map((org, index) => (
          <DraggableOrg
            org={org}
            editable={managing}
            index={index}
            onDelete={() => onDelete(org.id)}
            onUpdate={onUpdate}
            key={`org-${dragId}-${index}`}
          />
        ))}
      </DraggableItems>
    </>
  );
}

type DraggableOrgProps = Omit<OrgProps, 'onOrgDragStart'> & {
  index: number;
};

function DraggableOrg({ org, index, editable, onUpdate, onDelete }: DraggableOrgProps) {
  const { handleStartDragging } = useDragging();

  return (
    <Org
      org={org}
      editable={editable}
      onUpdate={onUpdate}
      onDelete={onDelete}
      onOrgDragStart={() => handleStartDragging(index)}
    />
  );
}
