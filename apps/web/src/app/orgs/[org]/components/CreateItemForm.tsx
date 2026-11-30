import { useForm } from '@tanstack/react-form';
import { Field, FieldLabel, FieldError } from '../../../../components/ui/field';
import { Input } from '../../../../components/ui/input';
import { useId } from 'react';
import { Textarea } from '../../../../components/ui/textarea';
import { Button } from '../../../../components/ui/button';
import { PartialItem } from '../../../../types/types';
import { z } from 'zod';
import { useGT } from 'gt-next';

type CreateItemFormProps = {
  onSave: (item: PartialItem) => void;
  onCancel: () => void;
};

export function CreateItemForm({ onSave, onCancel }: CreateItemFormProps) {
  const formId = useId();
  const gt = useGT();

  const form = useForm({
    validators: {
      onChange: z.object({
        name: z.string().trim().min(1),
        description: z.string()
      })
    },
    defaultValues: {
      name: '',
      description: ''
    },
    onSubmit: ({ value }) => {
      onSave({ name: value.name.trim(), description: value.description.trim() || null });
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
      <form.Field name="name">
        {(field) => (
          <div className="w-full">
            <Field>
              <FieldLabel htmlFor={`entry-name-${formId}`}>{gt('Name')}</FieldLabel>
              <Input
                id={`entry-name-${formId}`}
                placeholder={gt('Name')}
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
              />
              {field.state.meta.isTouched && <FieldError errors={field.state.meta.errors} />}
            </Field>
          </div>
        )}
      </form.Field>
      <form.Field name="description">
        {(field) => (
          <div className="w-full">
            <Field>
              <FieldLabel htmlFor={`entry-description-${formId}`}>
                {gt('Description (optional)')}
              </FieldLabel>
              <Textarea
                id={`entry-description-${formId}`}
                placeholder={gt('Description')}
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
              />
              {field.state.meta.isTouched && <FieldError errors={field.state.meta.errors} />}
            </Field>
          </div>
        )}
      </form.Field>
      <div className="flex gap-4 justify-end">
        <Button variant="outline" onClick={onCancel}>
          {gt('Cancel')}
        </Button>
        <form.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting]}>
          {([canSubmit, isSubmitting]) => (
            <Button type="submit" disabled={!canSubmit}>
              {isSubmitting ? gt('Saving...') : gt('Save')}
            </Button>
          )}
        </form.Subscribe>
      </div>
    </form>
  );
}
