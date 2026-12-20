// A reducer: a pure state change, applied through Store.update.
export type Reducer<S> = (state: S) => S

// The last `limit` items of a list with `item` appended.
export const appendBounded = <T>(list: readonly T[], item: T, limit: number): readonly T[] => [...list, item].slice(-limit)
