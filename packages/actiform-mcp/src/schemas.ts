import { z } from 'zod';

// One definition for what a tool returns: the MCP output schema and the TypeScript type.

export const validationSchema = z.object({
  status: z
    .enum(['valid', 'invalid', 'checking', 'unchecked'])
    .describe('unchecked: no validation has run on the current input yet.'),
  errors: z.array(z.string()),
});

export const submitSchema = z.object({
  status: z.enum(['idle', 'validating', 'submitting', 'success', 'error']),
  attempts: z.number().int(),
});

const fieldSchema = z.object({
  path: z.string().describe('Pass this exactly as given when you set the field.'),
  label: z.string(),
  description: z.string().optional(),
  type: z.enum(['string', 'number', 'boolean']),
  required: z.boolean(),
  options: z.array(z.union([z.string(), z.number()])).optional(),
  constraints: z.record(z.string(), z.unknown()).optional(),
  sensitive: z.boolean(),
  value: z.unknown().describe('Last validated value. "[redacted]" for a sensitive field.'),
  validation: validationSchema,
});

export const describeFormOutput = {
  title: z.string(),
  description: z.string().optional(),
  fields: z.array(fieldSchema),
  submit: submitSchema,
};

export const getStateOutput = {
  values: z.record(z.string(), z.unknown()),
  errors: z.array(z.object({ path: z.string(), messages: z.array(z.string()) })),
  formErrors: z.array(z.string()),
  dirty: z.boolean(),
  submit: submitSchema,
};

export type FieldDescription = z.infer<typeof fieldSchema>;
export type DescribeFormResult = z.infer<z.ZodObject<typeof describeFormOutput>>;
export type GetStateResult = z.infer<z.ZodObject<typeof getStateOutput>>;
