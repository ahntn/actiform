import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { onRequest } from '../shared/on-request';
import { OrderForm } from './order-form';

const meta = {
  title: 'Forms/Array',
  component: OrderForm,
} satisfies Meta<typeof OrderForm>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Every operation here is done with the keyboard alone. */
export const OrderLines: Story = {
  play: onRequest(async (context) => {
    const { canvas } = context;
    const line = (position: number) =>
      within(canvas.getByRole('group', { name: `Line ${String(position)}` }));
    const press = async (name: string) => {
      canvas.getByRole('button', { name }).focus();
      await userEvent.keyboard('{Enter}');
    };

    await userEvent.type(line(1).getByLabelText('Product'), 'Brass hinge');
    await press('Add line');
    const second = line(2).getByLabelText('Product');
    await waitFor(() => expect(second).toHaveFocus());

    await userEvent.type(second, 'Oak shelf');
    await userEvent.type(line(2).getByLabelText('Unit price'), '{Backspace}12.5');
    await userEvent.tab();
    await waitFor(() => expect(line(2).getByLabelText('Line total')).toHaveValue('12.50'));

    await press('Move line 2 up');
    await expect(line(1).getByLabelText('Product')).toHaveValue('Oak shelf');
    await expect(line(1).getByLabelText('Line total')).toHaveValue('12.50');
    await waitFor(() =>
      expect(canvas.getByRole('button', { name: 'Move line 1 up' })).toHaveFocus(),
    );

    await press('Remove line 1');
    await waitFor(() => expect(line(1).getByLabelText('Product')).toHaveFocus());
    await expect(line(1).getByLabelText('Product')).toHaveValue('Brass hinge');

    await press('Remove line 1');
    const add = canvas.getByRole('button', { name: 'Add line' });
    await waitFor(() => expect(add).toHaveFocus());
    await waitFor(() => expect(add).toHaveAccessibleDescription('Add at least one line.'));
  }),
};

export const SubmitWithoutLines: Story = {
  play: onRequest(async (context) => {
    const { canvas } = context;
    await userEvent.type(canvas.getByLabelText('Order reference'), 'A-1');
    await userEvent.click(canvas.getByRole('button', { name: 'Remove line 1' }));
    await userEvent.click(canvas.getByRole('button', { name: 'Place order' }));
    // The invalid path names the array itself, which the add button stands for.
    await waitFor(() => expect(canvas.getByRole('button', { name: 'Add line' })).toHaveFocus());
  }),
};
