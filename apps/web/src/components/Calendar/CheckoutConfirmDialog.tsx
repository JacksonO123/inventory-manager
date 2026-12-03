'use client';

import { z } from 'zod';
import { useForm } from '@tanstack/react-form';
import { T, Var, useGT } from 'gt-next';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { Button } from '../ui/button';
import { Field, FieldError, FieldLabel } from '../ui/field';
import { Input } from '../ui/input';

type CheckoutConfirmDialogProps = {
  open: boolean;
  itemName: string;
  borrowerName?: string;
  borrowerEmail?: string;
  onConfirm: () => void;
  onCancel: () => void;
};

const formSchema = z.object({
  email: z.email()
});

export function CheckoutConfirmDialog({
  open,
  itemName,
  borrowerName,
  borrowerEmail,
  onConfirm,
  onCancel
}: CheckoutConfirmDialogProps) {
  const gt = useGT();
  const form = useForm({
    defaultValues: {
      email: ''
    },
    validators: {
      onChange: formSchema,
      onSubmit: ({ value }) => {
        if (borrowerEmail === undefined) return undefined;
        const typed = value.email.trim().toLowerCase();
        const expected = borrowerEmail.trim().toLowerCase();
        if (typed !== expected) {
          return {
            form: gt('Email validation error'),
            fields: {
              email: gt("This does not match the borrower's email")
            }
          };
        }
        return undefined;
      }
    },
    onSubmit: () => {
      onConfirm();
    }
  });

  return (
    <Dialog open={open} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            <T>Check out <Var>{itemName}</Var>?</T>
          </DialogTitle>
          <p className="text-sm text-muted-foreground">
            {borrowerName !== undefined ? (
              <T>
                Type the borrower's email to confirm this is <Var>{borrowerName}</Var>.
              </T>
            ) : (
              <T>Type the borrower's email to confirm this is the right person.</T>
            )}
          </p>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation();
            form.handleSubmit();
          }}
          className="flex flex-col gap-4"
        >
          <form.Field name="email">
            {(emailField) => (
              <Field>
                <FieldLabel htmlFor={emailField.name}>
                  <T>Borrower email</T>
                </FieldLabel>
                <Input
                  id={emailField.name}
                  type="email"
                  placeholder="user@example.com"
                  value={emailField.state.value}
                  onChange={(e) => emailField.handleChange(e.target.value)}
                />
                {emailField.state.meta.isTouched && (
                  <FieldError
                    errors={emailField.state.meta.errors.map((item) => ({
                      message: typeof item === 'object' ? item.message : item
                    }))}
                  />
                )}
              </Field>
            )}
          </form.Field>
          <div className="flex gap-4">
            <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting]}>
              {([canSubmit, isSubmitting]) => (
                <Button type="submit" disabled={!canSubmit || isSubmitting} className="flex-1">
                  <T>Check out</T>
                </Button>
              )}
            </form.Subscribe>
            <Button type="button" onClick={onCancel} variant="outline" className="flex-1">
              <T>Cancel</T>
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
