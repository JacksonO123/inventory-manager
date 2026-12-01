import { useRouter } from 'next/navigation';
import { toast } from '../components/ui/toast';
import { tsr } from '../server/tsr';
import { Item, ItemAndBasicUserBorrower, PartialItem } from '../types/types';
import { tsrErrorMessage } from '../utils/utils';
import { useItemsFor } from './use-items-for';

export function useItemCrudFor(orgId: number) {
  const { items, setItems } = useItemsFor(orgId);
  const router = useRouter();

  // pages seed the item store from server data, and back/forward replays the cached copy of
  // that data, so refresh it after every change or the old item list comes back
  const refreshServerData = () => router.refresh();

  async function createItem(item: PartialItem) {
    const fullItem: ItemAndBasicUserBorrower = {
      ...item,
      id: -1,
      is_lent_out: false,
      borrower: null
    };
    setItems((prev) => [...prev, fullItem]);
    const res = await tsr.item.createItem.mutate({ body: { ...item, orgId: orgId } });
    if (res.status === 200) {
      setItems((items) => {
        const withoutReal = items.filter((item) => item.id !== res.body.id);
        return withoutReal.map((item) =>
          item.id === -1 ? { ...item, id: res.body.id, is_damaged: res.body.is_damaged } : item
        );
      });
      refreshServerData();
    } else {
      setItems((items) => items.filter((item) => item.id !== -1));
      toast.add({
        type: 'error',
        title: tsrErrorMessage(res.body, 'Failed to create item')
      });
    }
  }

  async function editItem(updatedItem: Item) {
    const prevItem = items.find((item) => item.id === updatedItem.id);
    if (!prevItem) return;

    setItems((prev) => prev.map((item) => (item.id === updatedItem.id ? updatedItem : item)));

    const { name, description, is_available, is_damaged } = updatedItem;
    const res = await tsr.item.editItem.mutate({
      params: { id: updatedItem.id },
      body: { name, description, is_available, is_damaged }
    });

    if (res.status !== 200) {
      setItems((prev) => prev.map((item) => (item.id === prevItem.id ? prevItem : item)));
      toast.add({
        type: 'error',
        title: tsrErrorMessage(res.body, 'Failed to update item')
      });
    } else {
      toast.add({ type: 'success', title: 'Successfully updated item' });
      refreshServerData();
    }
  }

  async function deleteItem(id: number) {
    const prevItem = items.find((item) => item.id === id);
    if (!prevItem) return;

    setItems((prev) => prev.filter((item) => item.id !== id));

    const res = await tsr.item.deleteItem.mutate({ params: { id } });

    if (res.status !== 200) {
      setItems((prev) => [prevItem, ...prev]);
      toast.add({
        type: 'error',
        title: tsrErrorMessage(res.body, 'Failed to delete item')
      });
    } else {
      toast.add({ type: 'success', title: 'Successfully deleted item' });
      refreshServerData();
    }
  }

  async function editItemFields(
    itemId: number,
    edits: Partial<Pick<Item, 'is_available' | 'is_damaged'>>
  ): Promise<boolean> {
    const prev = items.find((item) => item.id === itemId);
    if (prev === undefined) return false;

    setItems((items) => items.map((item) => (item.id === itemId ? { ...item, ...edits } : item)));

    const res = await tsr.item.editItem.mutate({ params: { id: itemId }, body: edits });

    if (res.status !== 200) {
      setItems((items) => items.map((item) => (item.id === itemId ? prev : item)));
      toast.add({
        type: 'error',
        title: tsrErrorMessage(res.body, 'Failed to update item')
      });
      return false;
    }

    toast.add({ type: 'success', title: 'Item updated' });
    refreshServerData();
    return true;
  }

  async function setLentOut(itemId: number, isLentOut: boolean): Promise<boolean> {
    const prev = items.find((item) => item.id === itemId);
    if (prev === undefined) return false;

    setItems((items) =>
      items.map((item) => (item.id === itemId ? { ...item, is_lent_out: isLentOut } : item))
    );

    const res = await tsr.item.setLentOut.mutate({
      params: { id: itemId },
      body: { is_lent_out: isLentOut }
    });

    if (res.status !== 200) {
      setItems((items) => items.map((item) => (item.id === itemId ? prev : item)));
      toast.add({
        type: 'error',
        title: tsrErrorMessage(res.body, 'Failed to update item')
      });
      return false;
    }

    toast.add({
      type: 'success',
      title: isLentOut ? 'Item checked out' : 'Item returned'
    });
    refreshServerData();
    return true;
  }

  return { createItem, editItemFields, setLentOut, editItem, deleteItem };
}
