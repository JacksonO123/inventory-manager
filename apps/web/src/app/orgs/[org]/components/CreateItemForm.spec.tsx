import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CreateItemForm } from './CreateItemForm';

// CreateItemForm calls useGT() (gt-next), which requires a <GTProvider> at the
// root of the tree. In this unit test we render it in isolation, so we stub
// useGT to a passthrough (source strings are returned unchanged) while
// preserving the rest of the gt-next module.
jest.mock('gt-next', () => ({
  ...jest.requireActual('gt-next'),
  useGT: () => (message: string) => message
}));

describe('CreateItemForm', () => {
  it('saves an empty description as null', async () => {
    const onSave = jest.fn();
    render(<CreateItemForm onSave={onSave} onCancel={jest.fn()} />);

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'HDMI cable' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({ name: 'HDMI cable', description: null })
    );
  });
  it('does not save a name that is only whitespace', async () => {
    const onSave = jest.fn();
    render(<CreateItemForm onSave={onSave} onCancel={jest.fn()} />);

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: '   ' } });

    const saveButton = screen.getByRole('button', { name: 'Save' });
    await waitFor(() => expect(saveButton).toHaveProperty('disabled', true));

    fireEvent.click(saveButton);
    expect(onSave).not.toHaveBeenCalled();
  });
});
