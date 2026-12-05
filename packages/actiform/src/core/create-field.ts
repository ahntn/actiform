import { createActor, type Actor } from 'xstate';

import { getSettings, registerField } from './field-config';
import { fieldMachine } from './field-machine';
import type { FieldConfig, FieldOptions } from './types';

export type FieldActor = Actor<typeof fieldMachine>;

/** A started field that has not had its mount event, so wiring can be added first. */
export const startField = <TValue>(
  config: FieldConfig<TValue>,
  options: FieldOptions = {},
): FieldActor => {
  const actor = createActor(fieldMachine, {
    input: { defaultValue: config.default, settings: getSettings(config) },
  });
  // Registered before start so that every action can already find the functions.
  registerField(actor, { config, options });
  actor.start();
  return actor;
};

export const createField = <TValue>(
  config: FieldConfig<TValue>,
  options: FieldOptions = {},
): FieldActor => {
  const actor = startField(config, options);
  // Sent here, not by a component, so a StrictMode double mount cannot validate twice.
  actor.send({ type: 'mount' });
  return actor;
};
