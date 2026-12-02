'use client';

import { useState } from 'react';
import { EllipsisVertical, Pencil, Trash } from 'lucide-react';
import { T, useGT } from 'gt-next';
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
  const gt = useGT();
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);

  return (
    <>
      <div>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                size="icon"
                variant="ghost"
                className="size-9 rounded-full hover:bg-black/15"
                aria-label={gt('Options for {name}', { name: item.name })}
              >
                <EllipsisVertical className="size-6" />
              </Button>
            }
          />
          <DropdownMenuContent>
            <DropdownMenuGroup>
              <DropdownMenuItem className="flex justify-between" onClick={() => setEditing(true)}>
                <T>Edit</T>
                <Pencil />
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                className="flex justify-between"
                onClick={() => setRemoving(true)}
              >
                <T>Remove</T>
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
            <DialogTitle>
              <T>Are you sure?</T>
            </DialogTitle>
            <DialogDescription>
              <T>Are you sure you want to delete this item?</T>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose
              render={
                <Button variant="outline">
                  <T>Cancel</T>
                </Button>
              }
            />
            <DialogClose
              render={
                <Button onClick={() => onDelete(item.id)} variant="destructive">
                  <T>Delete</T>
                </Button>
              }
            />
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editing} onOpenChange={onEditingChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              <T>Edit Item</T>
            </DialogTitle>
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
