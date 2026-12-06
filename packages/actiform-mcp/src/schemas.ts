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

export const setFieldInput = {
  path: z.string().max(200).describe('A path from describe_form, exactly as given.'),
  value: z
    .union([z.string(), z.number(), z.boolean()])
    .describe('Must match the field type: a JSON number for number fields, not a string.'),
};

export const setFieldOutput = {
  path: z.string(),
  accepted: z
    .boolean()
    .describe('False means the value was NOT stored and the field keeps its earlier value.'),
  value: z.unknown().describe('The field now. "[redacted]" for a sensitive field.'),
  validation: validationSchema,
  changedDependents: z
    .array(z.object({ path: z.string(), value: z.unknown() }))
    .describe('Other fields that changed because of this one.'),
  notice: z.string().optional(),
};

export const validateOutput = {
  valid: z.boolean().describe('True means the form could be submitted. It is not submitted.'),
  problems: z.array(
    z.object({
      path: z.string().describe('Empty for a problem with the form as a whole.'),
      message: z.string(),
    }),
  ),
};

export type FieldDescription = z.infer<typeof fieldSchema>;
export type DescribeFormResult = z.infer<z.ZodObject<typeof describeFormOutput>>;
export type GetStateResult = z.infer<z.ZodObject<typeof getStateOutput>>;
export type SetFieldResult = z.infer<z.ZodObject<typeof setFieldOutput>>;
export type ValidateResult = z.infer<z.ZodObject<typeof validateOutput>>;
