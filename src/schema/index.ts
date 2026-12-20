// imm_harness_ts/schema: what generated schema files import. Not meant for hand-written code.

// Filled in by generated files: args type name -> args type. defineTool's key is checked against it.
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface ArgsRegistry {}

export type ArgsKey = keyof ArgsRegistry & string

// The top-level keys a type names, without index signatures: zod infers an empty object as Record<string, never>,
// an empty interface is {}, and both mean "no args".
type Known<T> = { [K in keyof T as string extends K ? never : number extends K ? never : K]: T[K] }

// Compile-time check that a generated schema and its TS type match both ways.
export type SameType<A, B> = [Known<A>] extends [Known<B>] ? ([Known<B>] extends [Known<A>] ? true : false) : false
export type Assert<T extends true> = T

export { lookupArgs, MissingSchemaError, registeredKeys, registerArgs, requireArgs, type RegisteredArgs } from './registry.js'
export { fromZod, z } from './zod.js'
export { jsonSchemaArgs } from './json.js'
