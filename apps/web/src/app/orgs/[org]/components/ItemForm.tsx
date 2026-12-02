import { useForm } from '@tanstack/react-form';
import { Field, FieldLabel, FieldError } from '../../../../components/ui/field';
import { Input } from '../../../../components/ui/input';
import { useId } from 'react';
import { Textarea } from '../../../../components/ui/textarea';
import { Button } from '../../../../components/ui/button';
import { LabeledSwitch } from '../../../../components/LabeledSwitch';
import { PartialItem } from '../../../../types/types';
import { z } from 'zod';
import { T, useGT } from 'gt-next';

type CreateItemFormProps = {
  defaultValues?: PartialItem;
  onSave: (item: PartialItem) => void;
  onCancel: () => void;
};

export function ItemForm({ defaultValues, onSave, onCancel }: CreateItemFormProps) {
  const formId = useId();
  const gt = useGT();

  const form = useForm({
    validators: {
      onChange: z.object({
        name: z.string().trim().min(1),
        description: z.string(),
        svgDataUrl: z.string(),
        is_available: z.boolean(),
        is_damaged: z.boolean()
      })
    },
    defaultValues: {
      name: defaultValues?.name ?? '',
      description: defaultValues?.description ?? '',
      svgDataUrl: defaultValues?.svgDataUrl ?? '',
      is_available: defaultValues?.is_available ?? true,
      is_damaged: defaultValues?.is_damaged ?? false
    },
    onSubmit: ({ value }) => {
      onSave({
        name: value.name.trim(),
        description: value.description.trim() || null,
        svgDataUrl: value.svgDataUrl?.trim() || null,
        is_available: value.is_available,
        is_damaged: value.is_damaged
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
      className="flex flex-col gap-4 max-w-full"
    >
      <form.Field name="name">
        {(field) => (
          <div className="w-full">
            <Field>
              <FieldLabel htmlFor={`entry-name-${formId}`}>
                <T>Name</T>
              </FieldLabel>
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
                <T>Description (optional)</T>
              </FieldLabel>
              <Textarea
                id={`entry-description-${formId}`}
                placeholder={gt('Description')}
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
                className="max-w-full"
              />
              {field.state.meta.isTouched && <FieldError errors={field.state.meta.errors} />}
            </Field>
          </div>
        )}
      </form.Field>
      <form.Field name="svgDataUrl">
        {(field) => (
          <div className="w-full">
            <Field>
              <FieldLabel htmlFor={`entry-svg-url-${formId}`}>
                <T>Svg data url (optional)</T>
              </FieldLabel>
              <Input
                id={`entry-svg-url-${formId}`}
                placeholder={gt('Svg data url')}
                value={field.state.value ?? ''}
                onChange={(e) => field.handleChange(e.target.value)}
              />
              {field.state.meta.isTouched && <FieldError errors={field.state.meta.errors} />}
            </Field>
          </div>
        )}
      </form.Field>
      <form.Field name="is_available">
        {(field) => (
          <LabeledSwitch
            label={gt('Available')}
            checked={field.state.value}
            onCheckedChange={(checked) => field.handleChange(checked)}
          />
        )}
      </form.Field>
      <form.Field name="is_damaged">
        {(field) => (
          <LabeledSwitch
            label={gt('Damaged')}
            checked={field.state.value}
            onCheckedChange={(checked) => field.handleChange(checked)}
          />
        )}
      </form.Field>
      <div className="flex gap-4 justify-end">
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
