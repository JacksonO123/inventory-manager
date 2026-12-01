'use client';

import { QRCodeSVG } from 'qrcode.react';

type QrCodeProps = {
  value: string;
  size?: number;
};

export function QrCode({ value, size = 192 }: QrCodeProps) {
  return (
    <div className="rounded-xl bg-white p-4">
      <QRCodeSVG value={value} size={size} />
    </div>
  );
}
