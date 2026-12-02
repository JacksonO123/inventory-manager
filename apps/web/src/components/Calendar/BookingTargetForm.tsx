'use client';

import { useForm } from '@tanstack/react-form';
import { z } from 'zod';
import { Button } from '../ui/button';
import { Field, FieldError, FieldLabel } from '../ui/field';
import { Input } from '../ui/input';
import { Tabs, TabGroup, Tab, TabContent } from '../Tabs';
import { T, useGT } from 'gt-next';

export type BookingTargetFormResult = {
  borrowerEmail?: string;
};

type BookingTargetFormProps = {
  canBookForOther: boolean;
  externalValidator?: (email: string) => Promise<true | string>;
  onSubmit: (result: BookingTargetFormResult) => void;
  onCancel: () => void;
};

const formSchema = z.object({
  target: z.enum(['me', 'other']),
  email: z.email().nullable()
});

export function BookingTargetForm({
  canBookForOther,
  onSubmit,
  onCancel,
  externalValidator
}: BookingTargetFormProps) {
  const gt = useGT();
  const form = useForm({
    defaultValues: {
      target: 'me' as z.infer<typeof formSchema.shape.target>,
      email: null as string | null
    },
    validators: {
      onChange: formSchema,
      onSubmitAsync: async ({ value }) => {
        if (value.target === 'other') {
          if (value.email === null) {
            return {
              form: gt('Email validation error'),
              fields: {
                email: gt('Email expected')
              }
            };
          }

          const validatorRes = await externalValidator?.(value.email);
          if (validatorRes === undefined) return undefined;
          if (validatorRes === true) return undefined;

          return {
            form: gt('Email validation error'),
            fields: {
              email: validatorRes
            }
          };
        }

        return undefined;
      }
    },
    onSubmit: ({ value }) => {
      onSubmit({
        borrowerEmail: value.target === 'other' ? value.email?.trim() : undefined
      });
    }
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        form.handleSubmit();
      }}
      className="flex flex-col gap-4"
    >
      {canBookForOther && (
        <form.Field name="target">
          {(field) => (
            <Tabs
              tab={field.state.value}
              onTabChange={(tab) => field.handleChange(tab === 'other' ? 'other' : 'me')}
            >
              <TabGroup>
                <Tab value="me">
                  <T>For me</T>
                </Tab>
                <Tab value="other">
                  <T>For another user</T>
                </Tab>
              </TabGroup>
              <TabContent tab="me">
                <p className="text-sm text-muted-foreground">
                  <T>This will be attributed to your admin account.</T>
                </p>
              </TabContent>
              <form.Field name="email">
                {(emailField) => (
                  <TabContent tab="other">
                    <Field>
                      <FieldLabel htmlFor={emailField.name}>
                        <T>User email</T>
                      </FieldLabel>
                      <Input
                        id={emailField.name}
                        type="email"
                        placeholder="user@example.com"
                        value={emailField.state.value ?? ''}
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
                  </TabContent>
                )}
              </form.Field>
            </Tabs>
          )}
        </form.Field>
      )}
      <div className="flex gap-4">
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting]}>
          {([canSubmit, isSubmitting]) => (
            <Button type="submit" disabled={!canSubmit || isSubmitting} className="flex-1">
              <T>Yes</T>
            </Button>
          )}
        </form.Subscribe>
        <Button type="button" onClick={onCancel} variant="outline" className="flex-1">
          <T>Cancel</T>
        </Button>
      </div>
    </form>
  );
}
