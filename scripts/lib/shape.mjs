export function shaped(schema, value, what) {
  const result = schema.safeParse(value);
  if (!result.success) throw new Error(`unexpected ${what} shape`);
  return result.data;
}
