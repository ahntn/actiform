import { useForm } from 'actiform/react';

import { FormShell } from '../shared/form-shell';
import { TextField } from '../shared/text-field';
import { useFocusRegistry } from '../shared/use-focus-registry';
import { loginDefinition } from './definition';
import { signIn } from './sign-in';

export const LoginForm = () => {
  const form = useForm(loginDefinition);
  const registry = useFocusRegistry();
  return (
    <FormShell
      form={form}
      registry={registry}
      label="Sign in"
      submitLabel="Sign in"
      successMessage="Signed in."
      onSubmit={signIn}
    >
      <TextField
        node={form.child('email')}
        form={form}
        registry={registry}
        label="Email"
        type="email"
        hint="Use locked@example.test to see a server error."
      />
      <TextField
        node={form.child('password')}
        form={form}
        registry={registry}
        label="Password"
        type="password"
      />
    </FormShell>
  );
};
