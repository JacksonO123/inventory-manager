/**
 * Admins see every borrower's name and email. Everyone else sees them only on their own
 * reservations, so members can tell an item is taken without seeing who took it.
 */
export function redactBorrowerNames<
  T extends {
    borrower: string;
    borrowerName?: string;
    borrowerEmail?: string;
  }
>(reservations: T[], viewerId: string, canSeeAllNames: boolean): T[] {
  if (canSeeAllNames) return reservations;
  return reservations.map((reservation) =>
    reservation.borrower === viewerId
      ? reservation
      : { ...reservation, borrowerName: undefined, borrowerEmail: undefined }
  );
}
