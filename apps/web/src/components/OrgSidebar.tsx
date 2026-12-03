'use client';

import Link from 'next/link';
import { Item, Org, PartialOrg } from '../types/types';
import { useId, useState } from 'react';
import { Button } from './ui/button';
import { cn } from 'cn';
import { CreateOrgButton } from './CreateOrgButton';
import { ChevronRight, EllipsisVertical, Pencil, Trash } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger
} from './ui/dropdown-menu';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from './ui/dialog';
import { CreateOrgForm } from './Orgs';
import { useOrgs } from '../stores/orgs';
import { useSidebarToggle } from '../hooks/use-sidebar-toggle';
import { T, useGT } from 'gt-next';

type OrgSidebar = {
  current: string;
  onCreateOrg?: (org: PartialOrg) => void;
  onEditSubmit?: (org: Org) => void;
  onDelete?: (id: number) => void;
  itemsByOrg?: Record<number, Item[]>;
  currentItem?: {
    orgPath: string;
    itemId: number;
  };
};

export function OrgSidebar({
  current,
  onCreateOrg,
  onEditSubmit,
  onDelete,
  itemsByOrg,
  currentItem
}: OrgSidebar) {
  const { orgs } = useOrgs();
  const { toggle } = useSidebarToggle();
  const sidebarId = useId();

  return (
    <div className="h-full w-72 border-r p-4 flex flex-col gap-2 overflow-y-auto">
      {(toggle !== undefined || onCreateOrg !== undefined) && (
        <div className="flex gap-2">
          {toggle}
          {onCreateOrg && <CreateOrgButton onCreate={onCreateOrg} className="h-9 min-w-0 flex-1" />}
        </div>
      )}
      {orgs.map((org, index) => {
        const orgItems = itemsByOrg?.[org.id];
        const hasItems = orgItems !== undefined && orgItems.length > 0;
        const isCurrentOrg = currentItem !== undefined && currentItem.orgPath === org.path;

        if (hasItems) {
          return (
            <SidebarOrgDropdown
              key={`org-${index}-${sidebarId}`}
              org={org}
              items={orgItems}
              current={org.path === current}
              currentItemId={isCurrentOrg ? currentItem.itemId : undefined}
              defaultOpen={isCurrentOrg}
              onEditSubmit={onEditSubmit}
              onDelete={onDelete}
            />
          );
        }

        return (
          <SidebarLink
            key={`org-${index}-${sidebarId}`}
            org={org}
            current={org.path === current}
            onEditSubmit={onEditSubmit}
            onDelete={onDelete}
          />
        );
      })}
    </div>
  );
}

type SidebarLinkProps = {
  org: Org;
  current: boolean;
  onEditSubmit?: (org: Org) => void;
  onDelete?: (id: number) => void;
};

function SidebarLink({ org, current, onEditSubmit, onDelete }: SidebarLinkProps) {
  const [hovering, setHovering] = useState(false);
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);

  return (
    <div
      className={cn(
        'group/button relative flex w-full items-center justify-between gap-1.5 rounded-lg',
        'h-9 pl-2.5 pr-1',
        'duration-150 hover:bg-primary/20',
        current && 'bg-primary/10'
      )}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
    >
      <Link
        href={`/orgs/${org.path}`}
        className={cn(
          "inline-flex flex-1 items-center rounded-lg text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 cursor-pointer h-full"
        )}
      >
        <span>{org.name}</span>
      </Link>

      {onEditSubmit && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                size="icon"
                variant="ghost"
                className={cn(
                  'size-7 rounded-full hover:bg-black/15',
                  hovering ? 'opacity-100' : 'opacity-0'
                )}
              >
                <EllipsisVertical className="size-4" />
              </Button>
            }
          />
          <DropdownMenuContent>
            <DropdownMenuGroup>
              <DropdownMenuItem
                className="flex justify-between"
                onClick={() => {
                  setEditing(true);
                  setHovering(false);
                }}
              >
                <T>Edit</T>
                <Pencil />
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                className="flex justify-between"
                onClick={() => {
                  setRemoving(true);
                  setHovering(false);
                }}
              >
                <T>Remove</T>
                <Trash />
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      <OrgActionDialogs
        org={org}
        editing={editing}
        removing={removing}
        onEditingChange={setEditing}
        onRemovingChange={setRemoving}
        onEditSubmit={onEditSubmit}
        onDelete={onDelete}
      />
    </div>
  );
}

type SidebarOrgDropdownProps = {
  org: Org;
  items: Item[];
  current: boolean;
  currentItemId?: number;
  defaultOpen: boolean;
  onEditSubmit?: (org: Org) => void;
  onDelete?: (id: number) => void;
};

function SidebarOrgDropdown({
  org,
  items,
  current,
  currentItemId,
  defaultOpen,
  onEditSubmit,
  onDelete
}: SidebarOrgDropdownProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [hovering, setHovering] = useState(false);
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const gt = useGT();

  return (
    <div className="flex flex-col">
      <div
        className={cn(
          'group/button relative flex w-full items-center justify-between gap-1.5 rounded-lg',
          'h-9 pl-2.5 pr-1',
          'duration-150 hover:bg-primary/20',
          current && 'bg-primary/10'
        )}
        onMouseEnter={() => setHovering(true)}
        onMouseLeave={() => setHovering(false)}
      >
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-label={open ? gt('Collapse items') : gt('Expand items')}
          className={cn(
            'inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground',
            'transition-all outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50',
            'hover:bg-black/10 [&_svg]:pointer-events-none [&_svg]:shrink-0'
          )}
        >
          <ChevronRight
            className={cn('size-4 transition-transform duration-150', open && 'rotate-90')}
          />
        </button>
        <Link
          href={`/orgs/${org.path}`}
          className={cn(
            "inline-flex min-w-0 flex-1 items-center rounded-lg text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 cursor-pointer h-full"
          )}
        >
          <span className="truncate">{org.name}</span>
        </Link>

        {onEditSubmit && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  size="icon"
                  variant="ghost"
                  className={cn(
                    'size-7 rounded-full hover:bg-black/15',
                    hovering ? 'opacity-100' : 'opacity-0'
                  )}
                >
                  <EllipsisVertical className="size-4" />
                </Button>
              }
            />
            <DropdownMenuContent>
              <DropdownMenuGroup>
                <DropdownMenuItem
                  className="flex justify-between"
                  onClick={() => {
                    setEditing(true);
                    setHovering(false);
                  }}
                >
                  <T>Edit</T>
                  <Pencil />
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="destructive"
                  className="flex justify-between"
                  onClick={() => {
                    setRemoving(true);
                    setHovering(false);
                  }}
                >
                  <T>Remove</T>
                  <Trash />
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        <OrgActionDialogs
          org={org}
          editing={editing}
          removing={removing}
          onEditingChange={setEditing}
          onRemovingChange={setRemoving}
          onEditSubmit={onEditSubmit}
          onDelete={onDelete}
        />
      </div>

      {open && (
        <div className="flex flex-col gap-0.5 pl-5 pt-2">
          {items.map((item) => (
            <SidebarItem key={item.id} item={item} org={org} current={currentItemId === item.id} />
          ))}
        </div>
      )}
    </div>
  );
}

type SidebarItemProps = {
  item: Item;
  org: Org;
  current: boolean;
};

function SidebarItem({ item, org, current }: SidebarItemProps) {
  return (
    <Link
      href={`/orgs/${org.path}/${item.id}`}
      className={cn(
        'flex w-full items-center rounded-lg px-2.5 py-1.5 text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50',
        'hover:bg-primary/20',
        current ? 'bg-primary/15 text-primary' : 'text-foreground/80'
      )}
    >
      <span className="truncate">{item.name}</span>
    </Link>
  );
}

type OrgActionDialogsProps = {
  org: Org;
  editing: boolean;
  removing: boolean;
  onEditingChange: (editing: boolean) => void;
  onRemovingChange: (removing: boolean) => void;
  onEditSubmit?: (org: Org) => void;
  onDelete?: (id: number) => void;
};

function OrgActionDialogs({
  org,
  editing,
  removing,
  onEditingChange,
  onRemovingChange,
  onEditSubmit,
  onDelete
}: OrgActionDialogsProps) {
  return (
    <>
      <Dialog open={removing} onOpenChange={onRemovingChange}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              <T>Are you sure?</T>
            </DialogTitle>
            <DialogDescription>
              <T>Are you sure you want to delete this org?</T>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline"><T>Cancel</T></Button>} />
            <DialogClose
              render={
                <Button onClick={() => onDelete?.(org.id)} variant="destructive">
                  <T>Delete</T>
                </Button>
              }
            />
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editing} onOpenChange={onEditingChange}>
        <DialogContent>
          <CreateOrgForm
            defaultValues={org}
            onCancel={() => onEditingChange(false)}
            onSubmit={(updatedOrg) => {
              onEditSubmit?.({ ...updatedOrg, id: org.id });
              onEditingChange(false);
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
