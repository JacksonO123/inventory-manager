'use client';

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { formatReservationRange } from '../../utils/date';
import { ReservationWithOptionalBorrowerName } from '../../types/types';
import { QrCode } from './QrCode';

type QrCodeDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reservation: ReservationWithOptionalBorrowerName;
  verifyUrl: string;
};

export function QrCodeDialog({
  open,
  onOpenChange,
  reservation,
  verifyUrl
}: QrCodeDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-6">
        <DialogHeader>
          <DialogTitle>Check-out QR code</DialogTitle>
          <DialogDescription>
            The borrower scans this code to verify their identity and check the item out.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col items-center gap-4">
          <QrCode value={verifyUrl} />
          <p className="text-muted-foreground">{formatReservationRange(reservation)}</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
