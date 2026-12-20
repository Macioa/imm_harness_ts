// The final reply check: a non-empty string with no tool-call markup (some models write calls as text).

export const TOOL_MARKUP = /<\/?(?:[\w-]*function_calls?|[\w-]*tool_calls?|invoke|parameter)\b/i

export const validateReply = (text: unknown): string | null => {
  if (typeof text !== 'string') return null
  const trimmed = text.trim()
  return trimmed && !TOOL_MARKUP.test(trimmed) ? trimmed : null
}
