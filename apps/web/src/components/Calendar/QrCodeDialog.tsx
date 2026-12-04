'use client';

import { T, useGT, useLocale } from 'gt-next';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { formatReservationRange } from '../../utils/date';
import { ReservationWithOptionalBorrowerDetails } from '../../types/types';
import { QrCode } from './QrCode';

type QrCodeDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reservation: ReservationWithOptionalBorrowerDetails;
  verifyUrl: string;
};

export function QrCodeDialog({ open, onOpenChange, reservation, verifyUrl }: QrCodeDialogProps) {
  const gt = useGT();
  const locale = useLocale();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-6">
        <DialogHeader>
          <DialogTitle>
            <T>Check-out QR code</T>
          </DialogTitle>
          <DialogDescription>
            <T>The borrower scans this code to verify their identity and check the item out.</T>
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col items-center gap-4">
          <QrCode value={verifyUrl} />
          <p className="text-muted-foreground">{formatReservationRange(reservation, gt, locale)}</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
