import { field, object, type FieldNode } from 'actiform';
import { useField, useForm, useSubmission } from 'actiform/react';

const signUp = object({
  name: field({
    default: '',
    validate: (value) => (value === '' ? 'Enter a name.' : undefined),
  }),
});

const TextInput = ({ label, node }: { label: string; node: FieldNode<string> }) => {
  const { value, error, isTouched, onChange, onBlur } = useField(node);
  return (
    <label>
      {label}
      <input
        value={value ?? ''}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        onBlur={onBlur}
      />
      {isTouched && error !== undefined && <span role="alert">{error}</span>}
    </label>
  );
};

export const SignUpForm = () => {
  const form = useForm(signUp);
  const status = useSubmission(form, (submission) => submission.status);
  const isLocked = status === 'validating' || status === 'submitting';
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.submit((values) => {
          console.log(values.name);
        });
      }}
    >
      <fieldset disabled={isLocked}>
        <TextInput label="Name" node={form.child('name')} />
      </fieldset>
      <button type="submit">Sign up</button>
    </form>
  );
};
