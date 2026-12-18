import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { onRequest } from '../shared/on-request';
import { LargeForm } from './large-form';

const meta = {
  title: 'Forms/Large form',
  component: LargeForm,
} satisfies Meta<typeof LargeForm>;

export default meta;

type Story = StoryObj<typeof meta>;

export const HundredFields: Story = {
  args: { rowCount: 50 },
  play: onRequest(async (context) => {
    const { canvas, canvasElement } = context;
    const counts = () => canvas.getAllByTestId('render-count').map((node) => node.textContent);
    const first = within(canvas.getByRole('group', { name: 'Item 1' }));

    await waitFor(() => expect(counts().at(-1)).toBe('1'));
    await userEvent.type(first.getByLabelText('Note'), 'abc');

    // Only the field typed in rendered again.
    await expect(counts().filter((count) => count !== '1')).toHaveLength(1);
    await userEvent.click(within(canvasElement).getByRole('button', { name: /^Count fields/ }));
    await waitFor(() => expect(canvas.getByRole('status')).toHaveTextContent('1 of 100 fields'));
    // Asking for the count must not render the fields, or their counters contradict it.
    await expect(counts().filter((count) => count !== '1')).toHaveLength(1);
  }),
};

export const ThousandFields: Story = {
  args: { rowCount: 500 },
  play: onRequest(async (context) => {
    const { canvas } = context;
    await expect(canvas.getAllByTestId('render-count')).toHaveLength(1000);
  }),
};
