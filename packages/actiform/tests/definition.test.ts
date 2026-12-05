import { describe, expect, it } from 'vitest';

import { array, createForm, field, object } from '../src/core/index';

describe('definition', () => {
  it('rejects a key with a dot', () => {
    expect(() => object({ 'a.b': field({ default: '' }) })).toThrow('dot');
  });

  it('rejects an unknown dependency path', () => {
    const definition = object({ a: field({ default: '', dependsOn: ['nope'] }) });
    expect(() => createForm(definition)).toThrow('unknown path "nope"');
  });

  it.each([
    ['on itself', () => createForm(object({ a: field({ default: '', dependsOn: ['a'] }) }))],
    [
      'between siblings',
      () =>
        createForm(
          object({
            a: field({ default: '', dependsOn: ['b'] }),
            b: field({ default: '', dependsOn: ({ path }) => [path('a')] }),
          }),
        ),
    ],
    [
      'through an object around the field',
      () => createForm(object({ o: object({ a: field({ default: '', dependsOn: ['o'] }) }) })),
    ],
    [
      'through the rows of an array',
      () =>
        createForm(
          object({
            total: field({ default: 0, dependsOn: ['items'] }),
            items: array({ item: object({ a: field({ default: 0, dependsOn: ['total'] }) }) }),
          }),
        ),
    ],
  ])('rejects a loop %s', (_name, create) => {
    expect(create).toThrow('loop');
  });

  it('rejects row() outside an array', () => {
    const definition = object({
      a: field({ default: '', dependsOn: ({ row }) => [row('a')] }),
    });
    expect(() => createForm(definition)).toThrow('unknown path');
  });
});
