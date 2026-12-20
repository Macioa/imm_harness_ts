// Tool args as the harness sees them: a JSON schema for the model and a parser for its calls. Opaque: how a schema
// is built (generated from a TS type, or a raw JSON schema) is never part of the public API.

export type ParseResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: string }

export interface ArgsSchema<T> {
  readonly jsonSchema: Readonly<Record<string, unknown>>
  parse(value: unknown): T
  safeParse(value: unknown): ParseResult<T>
}

// What the generator reads off an args type's JSDoc.
export type ArgsMeta = { readonly description?: string; readonly examplePrompt?: string }
