import { toast } from '../components/ui/toast';
import { tsr } from '../server/tsr';
import { Item, ItemAndBasicUserBorrower, PartialItem } from '../types/types';
import { tsrErrorMessage } from '../utils/utils';
import { useItemsFor } from './use-items-for';

export function useItemCrudFor(orgId: number) {
  const { items, setItems } = useItemsFor(orgId);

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
      setItems((items) =>
        items.map((item) =>
          item.id === -1 ? { ...item, id: res.body.id, is_damaged: res.body.is_damaged } : item
        )
      );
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
    }
  }

  async function deleteItem(id: number) {
    const prevIndex = items.findIndex((item) => item.id === id);
    const prevItem = items[prevIndex];
    if (!prevItem) return;

    setItems((prev) => prev.filter((item) => item.id !== id));

    const res = await tsr.item.deleteItem.mutate({ params: { id } });

    if (res.status !== 200) {
      setItems((prev) => [...prev.slice(0, prevIndex), prevItem, ...prev.slice(prevIndex)]);
      toast.add({
        type: 'error',
        title: tsrErrorMessage(res.body, 'Failed to delete item')
      });
    } else {
      toast.add({ type: 'success', title: 'Successfully deleted item' });
    }
  }
  return { createItem, editItem, deleteItem };
}
