'use client';

import { useState } from 'react';
import { EllipsisVertical, Pencil, Trash } from 'lucide-react';
import { Item as ItemType } from '../../../../types/types';
import { Button } from '../../../../components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '../../../../components/ui/dropdown-menu';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '../../../../components/ui/dialog';
import { ItemForm } from './ItemForm';

type ItemActionsProps = {
  item: ItemType;
  onEditSubmit: (item: ItemType) => void;
  onDelete: (id: number) => void;
};

export function ItemActions({ item, onEditSubmit, onDelete }: ItemActionsProps) {
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);

  return (
    <>
      <div className="shrink-0 self-end pr-0 pb-2">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                size="icon"
                variant="ghost"
                className="size-9 rounded-full hover:bg-black/15"
                aria-label={`Options for ${item.name}`}
              >
                <EllipsisVertical className="size-6" />
              </Button>
            }
          />
          <DropdownMenuContent>
            <DropdownMenuGroup>
              <DropdownMenuItem className="flex justify-between" onClick={() => setEditing(true)}>
                Edit
                <Pencil />
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                className="flex justify-between"
                onClick={() => setRemoving(true)}
              >
                Remove
                <Trash />
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <ItemActionDialogs
        item={item}
        editing={editing}
        removing={removing}
        onEditingChange={setEditing}
        onRemovingChange={setRemoving}
        onEditSubmit={onEditSubmit}
        onDelete={onDelete}
      />
    </>
  );
}

type ItemActionDialogsProps = {
  item: ItemType;
  editing: boolean;
  removing: boolean;
  onEditingChange: (editing: boolean) => void;
  onRemovingChange: (removing: boolean) => void;
  onEditSubmit: (item: ItemType) => void;
  onDelete: (id: number) => void;
};

function ItemActionDialogs({
  item,
  editing,
  removing,
  onEditingChange,
  onRemovingChange,
  onEditSubmit,
  onDelete
}: ItemActionDialogsProps) {
  return (
    <>
      <Dialog open={removing} onOpenChange={onRemovingChange}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Are you sure?</DialogTitle>
            <DialogDescription>Are you sure you want to delete this item?</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline">Cancel</Button>} />
            <DialogClose
              render={
                <Button onClick={() => onDelete(item.id)} variant="destructive">
                  Delete
                </Button>
              }
            />
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editing} onOpenChange={onEditingChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Item</DialogTitle>
          </DialogHeader>
          <ItemForm
            defaultValues={item}
            onCancel={() => onEditingChange(false)}
            onSave={(updatedItem) => {
              onEditSubmit({ ...item, ...updatedItem });
              onEditingChange(false);
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
