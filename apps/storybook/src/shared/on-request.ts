import type { StoryObj } from '@storybook/react-vite';
import { FORCE_REMOUNT } from 'storybook/internal/core-events';
import { addons } from 'storybook/preview-api';

type Play = NonNullable<StoryObj['play']>;

// Set by the deploy workflow. Tests and local development leave it unset.
const isManual = import.meta.env.STORYBOOK_AUTOPLAY === 'off';

let requested: string | undefined;
if (isManual) {
  // Storybook has no setting for this. A remount is what its rerun buttons ask for.
  addons.getChannel().on(FORCE_REMOUNT, ({ storyId }: { storyId: string }) => {
    requested = storyId;
  });
}

/** In the deployed Storybook, runs `play` only when the visitor remounts the story. */
export const onRequest =
  (play: Play): Play =>
  async (context) => {
    if (isManual && requested !== context.id) {
      return;
    }
    requested = undefined;
    await play(context);
  };
