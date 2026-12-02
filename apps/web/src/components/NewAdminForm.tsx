import { useForm } from '@tanstack/react-form';
import { z } from 'zod';
import { Field, FieldError } from './ui/field';
import { Input } from './ui/input';
import { Button } from './ui/button';
import { T, useGT } from 'gt-next';

type NewAdminFormProps = {
  externalValidator?: (email: string) => Promise<true | string>;
  onCancel: () => void;
  onSubmit: (email: string) => void;
};

export function NewAdminForm({ externalValidator, onCancel, onSubmit }: NewAdminFormProps) {
  const gt = useGT();
  const form = useForm({
    validators: {
      onChange: z.object({
        email: z.email()
      }),
      onSubmitAsync: async ({ value }) => {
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
    },
    defaultValues: {
      email: ''
    },
    onSubmit: ({ value }) => {
      onSubmit(value.email);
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
      <form.Field name="email">
        {(field) => (
          <div className="w-full">
            <Field>
              <Input
                placeholder={gt('Email')}
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
              />
              {field.state.meta.isTouched && (
                <FieldError
                  errors={field.state.meta.errors.map((item) => ({
                    message: typeof item === 'object' ? item.message : item
                  }))}
                />
              )}
            </Field>
          </div>
        )}
      </form.Field>

      <div className="flex gap-4 w-full justify-end">
        <Button variant="outline" onClick={onCancel}>
          <T>Cancel</T>
        </Button>

        <form.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting]}>
          {([canSubmit, isSubmitting]) => (
            <Button type="submit" disabled={!canSubmit}>
              {isSubmitting ? <T>Saving...</T> : <T>Save</T>}
            </Button>
          )}
        </form.Subscribe>
      </div>
    </form>
  );
}
