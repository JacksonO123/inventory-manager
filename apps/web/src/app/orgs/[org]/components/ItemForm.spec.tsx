import { type ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ItemForm } from './ItemForm';

// ItemForm calls useGT() (gt-next) and renders <T> elements, both of which
// require a <GTProvider> at the root of the tree. In this unit test we render
// it in isolation, so we stub useGT to a passthrough (source strings are
// returned unchanged) and <T> to render its children as-is, while preserving
// the rest of the gt-next module.
jest.mock('gt-next', () => ({
  ...jest.requireActual('gt-next'),
  useGT: () => (message: string) => message,
  T: ({ children }: { children?: ReactNode }) => <>{children}</>
}));

// jsdom has no PointerEvent, which Base UI's Switch needs when clicked
beforeAll(() => {
  window.PointerEvent ??= MouseEvent as typeof PointerEvent;
});

describe('ItemForm', () => {
  it('saves an empty description as null', async () => {
    const onSave = jest.fn();
    render(<ItemForm onSave={onSave} onCancel={jest.fn()} />);

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'HDMI cable' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        name: 'HDMI cable',
        description: null,
        svgDataUrl: null,
        is_available: true,
        is_damaged: false
      })
    );
  });
  it('sends is_damaged as true when the Damaged switch is toggled', async () => {
    const onSave = jest.fn();
    render(<ItemForm onSave={onSave} onCancel={jest.fn()} />);

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'HDMI cable' } });
    fireEvent.click(screen.getByRole('switch', { name: 'Damaged' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        name: 'HDMI cable',
        description: null,
        svgDataUrl: null,
        is_available: true,
        is_damaged: true
      })
    );
  });
  it('sends is_available as false when the Available switch is toggled', async () => {
    const onSave = jest.fn();
    render(<ItemForm onSave={onSave} onCancel={jest.fn()} />);

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'HDMI cable' } });
    fireEvent.click(screen.getByRole('switch', { name: 'Available' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        name: 'HDMI cable',
        description: null,
        svgDataUrl: null,
        is_available: false,
        is_damaged: false
      })
    );
  });
  it('fills in the existing values when editing', async () => {
    const existingItem = {
      name: 'HDMI cable',
      description: null,
      svgDataUrl: null,
      is_available: false,
      is_damaged: true
    };
    const onSave = jest.fn();
    render(<ItemForm defaultValues={existingItem} onSave={onSave} onCancel={jest.fn()} />);

    expect(screen.getByLabelText('Name')).toHaveProperty('value', 'HDMI cable');
    expect(screen.getByLabelText('Description (optional)')).toHaveProperty('value', '');
    expect(screen.getByRole('switch', { name: 'Available' }).getAttribute('aria-checked')).toBe(
      'false'
    );
    expect(screen.getByRole('switch', { name: 'Damaged' }).getAttribute('aria-checked')).toBe(
      'true'
    );

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith(existingItem));
  });
  it('does not save a name that is only whitespace', async () => {
    const onSave = jest.fn();
    render(<ItemForm onSave={onSave} onCancel={jest.fn()} />);

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: '   ' } });

    const saveButton = screen.getByRole('button', { name: 'Save' });
    await waitFor(() => expect(saveButton).toHaveProperty('disabled', true));

    fireEvent.click(saveButton);
    expect(onSave).not.toHaveBeenCalled();
  });
});
