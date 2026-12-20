// Tool args for the harness tests, as plain TS types.

/** Echoes the text back in capitals. */
export interface EchoArgs {
  /** The text to echo */
  text: string
}

/** Fails until its scripted failures run out. */
export interface FlakyArgs {}
