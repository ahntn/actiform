import { array, field, object } from 'actiform';

export const FIELDS_PER_ROW = 2;

export const createInventoryDefinition = (rowCount: number) =>
  object({
    items: array({
      item: object({
        name: field({ default: '' }),
        note: field({ default: '' }),
      }),
      default: Array.from({ length: rowCount }, (_, index) => ({
        name: `Part ${String(index + 1)}`,
      })),
    }),
  });
