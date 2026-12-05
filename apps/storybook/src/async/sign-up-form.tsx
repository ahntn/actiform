import { useForm } from 'actiform/react';

import { wait } from '../shared/fake-server';
import { FormShell } from '../shared/form-shell';
import { TextField } from '../shared/text-field';
import { useFocusRegistry } from '../shared/use-focus-registry';
import { Availability } from './availability';
import { signUpDefinition } from './definition';

type SignUpFormProps = {
  /** How long the pretend server takes to answer a submit. */
  submitMs: number;
};

export const SignUpForm = (props: SignUpFormProps) => {
  const { submitMs } = props;
  const form = useForm(signUpDefinition);
  const registry = useFocusRegistry();
  const username = form.child('username');
  return (
    <FormShell
      form={form}
      registry={registry}
      label="Choose a username"
      submitLabel="Create account"
      successMessage="Account created."
      onSubmit={(_values, context) => wait(submitMs, context.signal)}
      isCancellable
    >
      <TextField
        node={username}
        form={form}
        registry={registry}
        label="Username"
        hint="marlin and pebble are taken."
        showsErrorAtOnce
      />
      <Availability node={username} />
    </FormShell>
  );
};
