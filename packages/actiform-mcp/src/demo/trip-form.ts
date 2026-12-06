import { appendFileSync } from 'node:fs';

import { createForm, field, KEEP, object, type SubmitHandler } from 'actiform';
import { zodValidator } from 'actiform/zod';
import { z } from 'zod';

import type { FormSpec } from '../spec';

// One schema per field, used twice: to validate, and to tell the agent the limits.
const name = z.string().min(2).max(60);
const email = z.email();
const guests = z.number().int().min(1).max(8);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the form YYYY-MM-DD');
const room = z.enum(['standard', 'suite']);
const country = z.enum(['US', 'DE']);
const currency = z.enum(['USD', 'EUR']);
const notes = z.string().max(500);
const accessCode = z.string().min(6, 'Must be at least 6 characters');

/**
 * Where the demo reports a submit. Set `ACTIFORM_MCP_DEMO_RECEIPT` to a file path and each
 * approved submission is appended there as one JSON line. The tests and the eval read it. With
 * no path set, nothing is written: a real submit would call your own service here.
 */
const writeReceipt: SubmitHandler = (values) => {
  const path = process.env['ACTIFORM_MCP_DEMO_RECEIPT'];
  if (path) {
    appendFileSync(path, `${JSON.stringify(values)}\n`);
  }
};

/** A small booking request that has something for an agent to get wrong. */
export const createTripSpec = (onSubmit: SubmitHandler = writeReceipt): FormSpec => {
  const form = createForm(
    object(
      {
        name: field({ default: '', validate: zodValidator(name) }),
        email: field({ default: '', validate: zodValidator(email) }),
        guests: field({ default: 1, validate: zodValidator(guests) }),
        checkIn: field({ default: '', validate: zodValidator(date) }),
        checkOut: field({ default: '', validate: zodValidator(date) }),
        room: field({ default: 'standard', validate: zodValidator(room) }),
        country: field({ default: 'US', validate: zodValidator(country) }),
        // Follows the country, so setting the country can change it.
        currency: field({
          default: 'USD',
          dependsOn: ['country'],
          react: ([chosen]) => (chosen === 'DE' ? 'EUR' : chosen === 'US' ? 'USD' : KEEP),
          validate: zodValidator(currency),
        }),
        notes: field({ default: '', validate: zodValidator(notes) }),
        accessCode: field({ default: '', validate: zodValidator(accessCode) }),
        // Not declared below, so an agent cannot see or set it. Submitted as it is.
        internalNote: field({ default: 'n/a' }),
      },
      {
        // Each date is fine alone. The pair is not, if the stay ends before it starts.
        validate: ({ checkIn, checkOut }) =>
          checkIn !== '' && checkOut !== '' && checkOut <= checkIn
            ? 'checkOut must be after checkIn'
            : undefined,
      },
    ),
  );
  return {
    form,
    title: 'Trip booking',
    description: 'A booking request for a stay. Dates are YYYY-MM-DD.',
    onSubmit,
    fields: {
      name: { type: 'string', label: 'Guest name', required: true, schema: name },
      email: { type: 'string', label: 'Email', required: true, schema: email },
      guests: { type: 'number', label: 'Number of guests', required: true, schema: guests },
      checkIn: { type: 'string', label: 'Check-in date', required: true, schema: date },
      checkOut: { type: 'string', label: 'Check-out date', required: true, schema: date },
      room: { type: 'string', label: 'Room type', options: ['standard', 'suite'] },
      country: { type: 'string', label: 'Country', options: ['US', 'DE'] },
      currency: {
        type: 'string',
        label: 'Currency',
        description: 'Follows the country unless you set it.',
        options: ['USD', 'EUR'],
      },
      notes: { type: 'string', label: 'Notes for the host', schema: notes },
      accessCode: {
        type: 'string',
        label: 'Access code',
        description: 'Given by the person. Never guess it.',
        required: true,
        sensitive: true,
        schema: accessCode,
      },
    },
  };
};
