export class Problem extends Error {
  constructor(
    readonly status: 400 | 401 | 402 | 403 | 404 | 409 | 413 | 429 | 502 | 503,
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}

export interface Field<T> {
  schema: Record<string, unknown>;
  required: boolean;
  parse(value: unknown): T;
}

export type Fields = Record<string, Field<any>>;
export type Input<F extends Fields> = { [K in keyof F]: F[K] extends Field<infer T> ? T : never };

const isEmpty = (value: unknown) => value === undefined || value === null || value === "";

export const text = (description: string, { max = 2000, format }: { max?: number; format?: RegExp } = {}): Field<string> => ({
  schema: { type: "string", description, maxLength: max },
  required: true,
  parse(value) {
    const result = typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "";
    if (!result) throw new Problem(400, "Fill this in.");
    if (result.length > max) throw new Problem(400, `Keep this under ${max.toLocaleString("en-US")} characters.`);
    if (format && !format.test(result)) throw new Problem(400, "This isn’t in the right format.");
    return result;
  },
});

export const number = (description: string, { min = 0, max = 1_000_000_000 }: { min?: number; max?: number } = {}): Field<number> => ({
  schema: { type: "integer", description, minimum: min, maximum: max },
  required: true,
  parse(value) {
    const result = typeof value === "string" ? Number(value) : value;
    if (typeof result !== "number" || !Number.isInteger(result) || result < min || result > max) {
      throw new Problem(400, `Enter a whole number from ${min.toLocaleString("en-US")} to ${max.toLocaleString("en-US")}.`);
    }
    return result;
  },
});

export const choice = <const T extends string>(description: string, options: readonly T[]): Field<T> => ({
  schema: { type: "string", description, enum: options },
  required: true,
  parse(value) {
    if (!options.includes(value as T)) throw new Problem(400, `Choose one of: ${options.join(", ")}.`);
    return value as T;
  },
});

export const flag = (description: string): Field<boolean> => ({
  schema: { type: "boolean", description },
  required: false,
  parse: (value) => value === true || value === "on" || value === "true",
});

export const list = <T>(description: string, item: Field<T>, max = 50): Field<T[]> => ({
  schema: { type: "array", description, items: item.schema, maxItems: max },
  required: true,
  parse(value) {
    const values = Array.isArray(value) ? value : isEmpty(value) ? [] : [value];
    if (values.length > max) throw new Problem(400, `Send ${max} at most.`);
    return values.map((entry) => item.parse(entry));
  },
});

export const object = <F extends Fields>(description: string, fields: F): Field<Input<F>> => ({
  schema: { description, ...toSchema(fields) },
  required: true,
  parse(value) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Problem(400, "Send an object.");
    return parseFields(fields, value as Record<string, unknown>);
  },
});

export const optional = <T>(field: Field<T>): Field<T | undefined> => ({
  schema: field.schema,
  required: false,
  parse: (value) => (isEmpty(value) ? undefined : field.parse(value)),
});

export function parseFields<F extends Fields>(fields: F, values: Record<string, unknown>): Input<F> {
  const entries = Object.entries(fields).map(([name, field]) => {
    try {
      return [name, field.parse(values[name])];
    } catch (error) {
      if (error instanceof Problem) throw new Problem(error.status, error.message, error.field ? `${name}.${error.field}` : name);
      throw error;
    }
  });
  return Object.fromEntries(entries);
}

export const toSchema = (fields: Fields) => ({
  type: "object",
  properties: Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.schema])),
  required: Object.keys(fields).filter((name) => fields[name]!.required),
});
