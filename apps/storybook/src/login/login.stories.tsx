import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor } from 'storybook/test';

import { onRequest } from '../shared/on-request';
import { LoginForm } from './login-form';
import { LOCKED_EMAIL } from './sign-in';

const meta = {
  title: 'Forms/Login',
  component: LoginForm,
} satisfies Meta<typeof LoginForm>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: onRequest(async (context) => {
    const { canvas } = context;
    const email = canvas.getByLabelText('Email');
    const password = canvas.getByLabelText('Password');
    const submit = canvas.getByRole('button', { name: 'Sign in' });

    await userEvent.click(submit);
    await waitFor(() => expect(email).toHaveFocus());
    await expect(email).toHaveAttribute('aria-invalid', 'true');
    await expect(email).toHaveAccessibleDescription(/Enter a valid email address\./);

    await userEvent.type(email, 'sam@example.test');
    await userEvent.type(password, 'long enough{Enter}');
    await waitFor(() => expect(canvas.getByRole('status')).toHaveTextContent('Signed in.'));
    // Enter was pressed in the password input, which the lock disabled for a moment.
    await expect(password).toHaveFocus();
  }),
};

export const ServerError: Story = {
  play: onRequest(async (context) => {
    const { canvas } = context;
    const email = canvas.getByLabelText('Email');

    await userEvent.type(email, LOCKED_EMAIL);
    await userEvent.type(canvas.getByLabelText('Password'), 'long enough{Enter}');
    await waitFor(() => expect(email).toHaveFocus());
    await expect(email).toHaveAccessibleDescription(/This account is locked\./);
    await expect(canvas.getByText('Sign-in failed.')).toBeVisible();

    await userEvent.type(email, 'x');
    await waitFor(() => expect(canvas.queryByText('Sign-in failed.')).toBeNull());
    await expect(email).not.toHaveAccessibleDescription(/locked\./);
  }),
};
