import { act, renderHook } from '@testing-library/react';
import { useItemCrudFor } from './use-item-crud';
import { tsr } from '../server/tsr';
import { toast } from '../components/ui/toast';
import { useItems } from '../stores/items';
import { Item } from '../types/types';

// The hook calls useGT() (gt-next), which requires a <GTProvider> at the root of
// the tree. In unit tests we render the hook in isolation, so we stub useGT to a
// passthrough (source strings are returned unchanged) while preserving the rest
// of the gt-next module.
jest.mock('gt-next', () => ({
  ...jest.requireActual('gt-next'),
  useGT: () => (message: string) => message
}));

jest.mock('../server/tsr', () => ({
  tsr: {
    item: {
      createItem: { mutate: jest.fn() },
      editItem: { mutate: jest.fn() },
      deleteItem: { mutate: jest.fn() }
    }
  }
}));

jest.mock('../components/ui/toast', () => ({
  toast: { add: jest.fn() }
}));

const mockedCreate = (tsr as any).item.createItem.mutate;
const mockedEdit = (tsr as any).item.editItem.mutate;
const mockedDelete = (tsr as any).item.deleteItem.mutate;
const mockedToastAdd = (toast as any).add;

const orgId = 1;

function makeItem(id: number, name: string): Item {
  return {
    id,
    name,
    description: null,
    svgDataUrl: null,
    is_available: true,
    is_lent_out: false,
    is_damaged: false
  };
}

const items = [makeItem(1, 'Charger'), makeItem(2, 'HDMI cable'), makeItem(3, 'Mouse')];

beforeEach(() => {
  jest.clearAllMocks();
  useItems.setState({ items: { [orgId]: items } });
});

function renderCrudHook() {
  return renderHook(() => useItemCrudFor(orgId));
}

function storedItems() {
  return useItems.getState().items[orgId];
}

describe('createItem', () => {
  it('replaces the temporary id with the server id and keeps availability on success', async () => {
    const newItem = {
      name: 'Keyboard',
      description: null,
      svgDataUrl: null,
      is_available: false,
      is_damaged: false
    };
    mockedCreate.mockResolvedValue({ status: 200, body: { id: 10, is_damaged: false } });
    const { result } = renderCrudHook();

    await act(async () => {
      await result.current.createItem(newItem);
    });

    expect(mockedCreate).toHaveBeenCalledWith({ body: { ...newItem, orgId } });
    expect(storedItems()).toEqual([
      ...items,
      { ...newItem, id: 10, is_lent_out: false, borrower: null }
    ]);
    // createItem only toasts when it fails
    expect(mockedToastAdd).not.toHaveBeenCalled();
  });

  it('removes the temporary item and toasts the server message on failure', async () => {
    const newItem = {
      name: 'Keyboard',
      description: null,
      svgDataUrl: null,
      is_available: false,
      is_damaged: false
    };
    // checked inside the mock, while the request is still in progress
    let itemsDuringRequest: Item[] | undefined;
    mockedCreate.mockImplementation(async () => {
      itemsDuringRequest = storedItems();
      return { status: 500, body: { message: 'Database error' } };
    });
    const { result } = renderCrudHook();

    await act(async () => {
      await result.current.createItem(newItem);
    });

    expect(mockedCreate).toHaveBeenCalledWith({ body: { ...newItem, orgId } });
    expect(itemsDuringRequest).toEqual([
      ...items,
      { ...newItem, id: -1, is_lent_out: false, borrower: null }
    ]);
    expect(storedItems()).toEqual(items);
    expect(mockedToastAdd).toHaveBeenCalledWith({ type: 'error', title: 'Database error' });
  });
});

describe('editItem', () => {
  it('keeps the new values and toasts on success', async () => {
    const updatedItem = { ...items[1]!, name: 'USB-C cable', is_available: false };
    mockedEdit.mockResolvedValue({ status: 200, body: { id: 2 } });
    const { result } = renderCrudHook();

    await act(async () => {
      await result.current.editItem(updatedItem);
    });

    expect(mockedEdit).toHaveBeenCalledWith({
      params: { id: 2 },
      body: {
        name: 'USB-C cable',
        description: null,
        is_available: false,
        is_damaged: false,
        svgDataUrl: null
      }
    });
    expect(storedItems()).toEqual([items[0], updatedItem, items[2]]);
    expect(mockedToastAdd).toHaveBeenCalledWith({
      type: 'success',
      title: 'Successfully updated item'
    });
  });

  it('restores the old item and toasts the server message on failure', async () => {
    const updatedItem = { ...items[1]!, name: 'USB-C cable', is_available: false };
    let itemsDuringRequest: Item[] | undefined;
    mockedEdit.mockImplementation(async () => {
      itemsDuringRequest = storedItems();
      return { status: 404, body: { message: 'Item not found' } };
    });
    const { result } = renderCrudHook();

    await act(async () => {
      await result.current.editItem(updatedItem);
    });

    expect(mockedEdit).toHaveBeenCalledWith({
      params: { id: 2 },
      body: {
        name: 'USB-C cable',
        description: null,
        is_available: false,
        is_damaged: false,
        svgDataUrl: null
      }
    });
    expect(itemsDuringRequest).toEqual([items[0], updatedItem, items[2]]);
    expect(storedItems()).toEqual(items);
    expect(mockedToastAdd).toHaveBeenCalledWith({ type: 'error', title: 'Item not found' });
  });
});

describe('deleteItem', () => {
  it('removes the item and toasts on success', async () => {
    mockedDelete.mockResolvedValue({ status: 200, body: { id: 2 } });
    const { result } = renderCrudHook();

    await act(async () => {
      await result.current.deleteItem(2);
    });

    expect(mockedDelete).toHaveBeenCalledWith({ params: { id: 2 } });
    expect(storedItems()).toEqual([items[0], items[2]]);
    expect(mockedToastAdd).toHaveBeenCalledWith({
      type: 'success',
      title: 'Successfully deleted item'
    });
  });

  it('puts the item back at the front of the list and toasts the server message on failure', async () => {
    let itemsDuringRequest: Item[] | undefined;
    mockedDelete.mockImplementation(async () => {
      itemsDuringRequest = storedItems();
      return { status: 409, body: { message: 'Item is currently lent out' } };
    });
    const { result } = renderCrudHook();

    await act(async () => {
      await result.current.deleteItem(2);
    });

    expect(mockedDelete).toHaveBeenCalledWith({ params: { id: 2 } });
    expect(itemsDuringRequest).toEqual([items[0], items[2]]);
    expect(storedItems()).toEqual([items[1], items[0], items[2]]);
    expect(mockedToastAdd).toHaveBeenCalledWith({
      type: 'error',
      title: 'Item is currently lent out'
    });
  });
});
