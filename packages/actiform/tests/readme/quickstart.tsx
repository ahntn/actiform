import { field, object } from 'actiform';
import { useField, useForm } from 'actiform/react';

const form = object({
  name: field({ default: '', validate: (v) => (v === '' ? 'Enter a name.' : undefined) }),
});

export const NameForm = () => {
  const { value, error, onChange, onBlur } = useField(useForm(form).child('name'));
  return (
    <input
      value={value ?? ''}
      onChange={(event) => {
        onChange(event.target.value);
      }}
      onBlur={onBlur}
      aria-invalid={error !== undefined}
    />
  );
};
