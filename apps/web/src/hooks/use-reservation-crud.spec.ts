import { act, renderHook } from '@testing-library/react';
import { useReservationCrudForItem } from './use-reservation-crud';
import { tsr } from '../server/tsr';
import { toast } from '../components/ui/toast';
import { useReservations } from '../stores/reservations';
import { ReservationWithOptionalBorrowerDetails } from '../types/types';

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
    reservation: {
      updateReservation: { mutate: jest.fn() },
      deleteReservation: { mutate: jest.fn() }
    }
  }
}));

jest.mock('../components/ui/toast', () => ({
  toast: { add: jest.fn() }
}));

const mockedUpdate = (tsr as any).reservation.updateReservation.mutate;
const mockedDelete = (tsr as any).reservation.deleteReservation.mutate;
const mockedToastAdd = (toast as any).add;

const orgId = 1;
const itemId = 1;
const start = new Date('2026-01-01T00:00:00Z');
const end = new Date('2026-01-01T01:00:00Z');
const reservation: ReservationWithOptionalBorrowerDetails = {
  id: '5',
  orgId,
  itemId,
  status: 'accepted',
  start,
  end,
  allDay: false,
  borrower: 'u1',
  borrowerName: 'Alice'
};

beforeEach(() => {
  jest.clearAllMocks();
  useReservations.setState({ reservations: {}, tempReservations: null });
  useReservations.getState().setReservationsFor(itemId, [reservation]);
});

function renderCrudHook() {
  return renderHook(() => useReservationCrudForItem(orgId, itemId));
}

describe('updateReservation', () => {
  it('returns false without calling the api when the reservation is unknown', async () => {
    const { result } = renderCrudHook();

    let ok = true;
    await act(async () => {
      ok = await result.current.updateReservation('missing', start, end);
    });

    expect(ok).toBe(false);
    expect(mockedUpdate).not.toHaveBeenCalled();
  });

  it('optimistically updates the store, calls the api, and toasts on success', async () => {
    mockedUpdate.mockResolvedValue({ status: 200, body: { id: '5', status: 'accepted' } });
    const { result } = renderCrudHook();

    const newStart = new Date('2026-01-02T00:00:00Z');
    const newEnd = new Date('2026-01-02T01:00:00Z');

    let ok = false;
    await act(async () => {
      ok = await result.current.updateReservation('5', newStart, newEnd);
    });

    expect(ok).toBe(true);
    expect(mockedUpdate).toHaveBeenCalledWith({
      body: { itemId, reservationId: 5, start: newStart, end: newEnd }
    });
    expect(useReservations.getState().reservations[itemId]![0]!.start).toBe(newStart);
    expect(useReservations.getState().reservations[itemId]![0]!.end).toBe(newEnd);
    expect(useReservations.getState().reservations[itemId]![0]!.status).toBe('accepted');
    expect(mockedToastAdd).toHaveBeenCalledWith({
      type: 'success',
      title: 'Successfully updated reservation'
    });
  });

  it('syncs the store to pending and toasts the approval notice when the update converts to a request', async () => {
    mockedUpdate.mockResolvedValue({ status: 200, body: { id: '5', status: 'pending' } });
    const { result } = renderCrudHook();

    const newStart = new Date('2026-01-02T00:00:00Z');
    const newEnd = new Date('2026-01-02T05:00:00Z');

    let ok = false;
    await act(async () => {
      ok = await result.current.updateReservation('5', newStart, newEnd);
    });

    expect(ok).toBe(true);
    expect(useReservations.getState().reservations[itemId]![0]!.status).toBe('pending');
    expect(mockedToastAdd).toHaveBeenCalledWith({
      type: 'success',
      title: 'Reservation requested',
      description: 'An admin needs to approve it before it is confirmed'
    });
  });

  it('rolls back the store and toasts the server message on failure', async () => {
    mockedUpdate.mockResolvedValue({ status: 409, body: { message: 'Reservation overlaps' } });
    const { result } = renderCrudHook();

    const newStart = new Date('2026-01-02T00:00:00Z');
    const newEnd = new Date('2026-01-02T01:00:00Z');

    let ok = true;
    await act(async () => {
      ok = await result.current.updateReservation('5', newStart, newEnd);
    });

    expect(ok).toBe(false);
    expect(useReservations.getState().reservations[itemId]![0]!.start).toBe(start);
    expect(useReservations.getState().reservations[itemId]![0]!.end).toBe(end);
    expect(mockedToastAdd).toHaveBeenCalledWith({
      type: 'error',
      title: 'Reservation overlaps'
    });
  });
});

describe('deleteReservation', () => {
  it('returns false without calling the api when the reservation is unknown', async () => {
    const { result } = renderCrudHook();

    let ok = true;
    await act(async () => {
      ok = await result.current.deleteReservation('missing');
    });

    expect(ok).toBe(false);
    expect(mockedDelete).not.toHaveBeenCalled();
  });

  it('removes the reservation from the store and toasts on success', async () => {
    mockedDelete.mockResolvedValue({ status: 200, body: {} });
    const { result } = renderCrudHook();

    let ok = false;
    await act(async () => {
      ok = await result.current.deleteReservation('5');
    });

    expect(ok).toBe(true);
    expect(mockedDelete).toHaveBeenCalledWith({ body: { itemId, reservationId: 5 } });
    expect(useReservations.getState().reservations[itemId]).toEqual([]);
    expect(mockedToastAdd).toHaveBeenCalledWith({
      type: 'success',
      title: 'Successfully deleted reservation'
    });
  });

  it('restores the reservation and toasts the server message on failure', async () => {
    mockedDelete.mockResolvedValue({ status: 404, body: { message: 'Reservation not found' } });
    const { result } = renderCrudHook();

    let ok = true;
    await act(async () => {
      ok = await result.current.deleteReservation('5');
    });

    expect(ok).toBe(false);
    expect(useReservations.getState().reservations[itemId]).toEqual([reservation]);
    expect(mockedToastAdd).toHaveBeenCalledWith({
      type: 'error',
      title: 'Reservation not found'
    });
  });
});
