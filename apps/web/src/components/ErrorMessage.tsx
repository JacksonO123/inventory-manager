'use client';

import { useState } from 'react';
import { cn } from 'cn';
import { Button } from './ui/button';
import { X } from 'lucide-react';
import { toast } from './ui/toast';
import { T, useGT } from 'gt-next';

type ErrorMessageProps = React.ComponentProps<'div'> & { message: string; closable?: boolean };

export function ErrorMessage(props: ErrorMessageProps) {
  const { message, className, closable = false, ...others } = props;
  const [open, setOpen] = useState(true);
  const gt = useGT();

  function handleClose() {
    if (closable) {
      setOpen(false);
    } else {
      toast.add({
        title: gt('No, go fix it'),
        type: 'error'
      });
    }
  }

  return open ? (
    <div
      {...others}
      className={cn(className, 'bg-red-400 text-white rounded-md p-3 flex gap-2 flex-col max-w-xl')}
    >
      <div className="flex justify-between">
        <h1 className="font-bold text-xl">
          <T>Error</T>
        </h1>
        <Button
          variant="ghost"
          onClick={handleClose}
          size="icon"
          className="hover:bg-white/30 hover:text-white"
        >
          <X />
        </Button>
      </div>
      <p>{message}</p>
    </div>
  ) : null;
}
