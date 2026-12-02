import { useForm, useSelector } from '@tanstack/react-form';
import { PartialOrg } from '../../types/types';
import { Field, FieldError, FieldLabel } from '../ui/field';
import { Input } from '../ui/input';
import { useId } from 'react';
import { Textarea } from '../ui/textarea';
import { Button } from '../ui/button';
import { z } from 'zod';
import { T, useGT } from 'gt-next';

type CreateOrgFormProps = {
  defaultValues?: PartialOrg;

  onSubmit: (org: PartialOrg) => void;
  onCancel: () => void;
};

export function CreateOrgForm({ defaultValues, onSubmit, onCancel }: CreateOrgFormProps) {
  const formId = useId();
  const gt = useGT();

  const form = useForm({
    validators: {
      onChange: z.object({
        name: z.string().trim().min(1),
        description: z.string().trim().min(1),
        path: z.string(),
        svgDataUrl: z.string().nullable()
      })
    },
    defaultValues: defaultValues ?? {
      name: '',
      description: '',
      path: '',
      svgDataUrl: ''
    },
    onSubmit: ({ value }) => {
      const obj: PartialOrg = {
        name: value.name.trim(),
        description: value.description.trim(),
        path: value.path.trim() || calculateDefaultPath(value.name.trim()),
        svgDataUrl: value.svgDataUrl?.trim() || null
      };
      onSubmit(obj);
    }
  });

  const orgName = useSelector(form.store, (form) => form.values.name);

  function calculateDefaultPath(name: string) {
    return name
      .trim()
      .toLowerCase()
      .split(' ')
      .filter((item) => item.length > 0)
      .join('-');
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        form.handleSubmit();
      }}
    >
      <form.Field name="name">
        {(field) => (
          <div className="w-full">
            <Field>
              <FieldLabel htmlFor={`org-name-${formId}`}>
                <T>Name</T>
              </FieldLabel>
              <Input
                id={`org-name-${formId}`}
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
              <FieldLabel htmlFor={`org-description-${formId}`}>
                <T>Description</T>
              </FieldLabel>
              <Textarea
                id={`org-description-${formId}`}
                placeholder={gt('Description')}
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
              />
              {field.state.meta.isTouched && <FieldError errors={field.state.meta.errors} />}
            </Field>
          </div>
        )}
      </form.Field>
      <form.Field name="path">
        {(field) => (
          <div className="w-full">
            <Field>
              <FieldLabel htmlFor={`org-path-${formId}`}>
                <T>Path (optional)</T>
              </FieldLabel>
              <Input
                id={`org-path-${formId}`}
                placeholder={calculateDefaultPath(orgName)}
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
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
              <FieldLabel htmlFor={`org-svg-url-${formId}`}>
                <T>Svg data url (optional)</T>
              </FieldLabel>
              <Input
                id={`org-svg-url-${formId}`}
                placeholder={gt('Svg data url')}
                value={field.state.value ?? ''}
                onChange={(e) => field.handleChange(e.target.value)}
              />
              {field.state.meta.isTouched && <FieldError errors={field.state.meta.errors} />}
            </Field>
          </div>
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
