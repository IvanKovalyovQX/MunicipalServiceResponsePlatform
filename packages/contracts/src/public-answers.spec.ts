import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { parse } from 'yaml';

interface Schema {
  readonly $ref?: string;
  readonly type?: string | string[];
  readonly additionalProperties?: boolean | Schema;
  readonly properties?: Record<string, Schema>;
  readonly items?: Schema;
  readonly oneOf?: Schema[];
}
interface Operation {
  readonly security?: object[];
  readonly responses: Record<string, { content?: Record<string, { schema: Schema }> }>;
}
const api = parse(readFileSync(new URL('../openapi/api.yaml', import.meta.url), 'utf8')) as {
  paths: Record<string, Record<string, Operation>>;
  components: { schemas: Record<string, Schema> };
};

/** Every object that a schema can hold, with its place. */
function objectsOf(schema: Schema, place: string): [string, Schema][] {
  if (schema.$ref) {
    const name = schema.$ref.split('/').at(-1) ?? '';
    const found = api.components.schemas[name];
    if (!found) throw new Error(`Unknown schema ${name}`);
    return objectsOf(found, place);
  }
  return [
    ...(schema.properties ? [[place, schema] as [string, Schema]] : []),
    ...Object.entries(schema.properties ?? {}).flatMap(([name, it]) =>
      objectsOf(it, `${place}.${name}`),
    ),
    ...(schema.items ? objectsOf(schema.items, `${place}[]`) : []),
    ...(schema.oneOf ?? []).flatMap((it) => objectsOf(it, place)),
  ];
}

const PUBLIC = [
  '/objects/{id}/complaints',
  '/complaints/{id}',
  '/cities/{cityId}/limits',
  '/cities/{cityId}/rejection-reasons',
];

test.each(PUBLIC)('AC-NFR-02, PRV-01: the public answer of %s is closed', (path) => {
  const operation = api.paths[path]?.get;
  expect(operation?.security).toEqual([]);
  const schema = operation?.responses['200']?.content?.['application/json']?.schema;
  const objects = objectsOf(schema ?? {}, path);
  expect(objects.length).toBeGreaterThan(0);
  for (const [place, { additionalProperties }] of objects) {
    expect(additionalProperties, place).toBe(false);
  }
  const names = objects.flatMap(([, { properties }]) => Object.keys(properties ?? {}));
  const forbidden =
    /author|citizen|resident|number|unit|assignee|due|deadline|sla|priority|moderation|version|comment|rejection|email/i;
  expect(names.filter((name) => forbidden.test(name))).toEqual([]);
});

test('stage1-moderation AC-37 HIS-07: a subscriber learns the reason of a rejection, and no more', () => {
  const answer = api.paths['/me/followed-complaints/{id}']?.get?.responses['200'];
  const objects = objectsOf(answer?.content?.['application/json']?.schema ?? {}, 'view');
  const fields = Object.fromEntries(
    objects.map(([place, { properties }]) => [place, Object.keys(properties ?? {}).toSorted()]),
  );
  expect(fields).toEqual({
    view: ['category', 'createdAt', 'id', 'reason', 'rejectedAt', 'status', 'timeZone'],
    'view.category': ['id', 'name'],
    'view.category.name': ['en', 'uk'],
    'view.reason': ['name'],
    'view.reason.name': ['en', 'uk'],
  });
  for (const [place, { additionalProperties }] of objects) {
    expect(additionalProperties, place).toBe(false);
  }
});
