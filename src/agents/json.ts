/**
 * Robustly extract a JSON value from model output. Models often wrap JSON in prose or
 * ```json fences despite instructions; this pulls out the first balanced array/object.
 */
export function extractJson<T>(raw: string): T {
  let text = raw.trim();

  // Prefer a fenced block if present.
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence?.[1]) text = fence[1].trim();

  // Otherwise slice from the first opening bracket to the last matching closing one.
  const firstObj = text.indexOf("{");
  const firstArr = text.indexOf("[");
  const candidates = [firstObj, firstArr].filter((i) => i !== -1);
  if (candidates.length === 0) {
    throw new Error(`No JSON found in model output:\n${raw.slice(0, 400)}`);
  }
  const start = Math.min(...candidates);
  const open = text[start];
  const close = open === "{" ? "}" : "]";
  const end = text.lastIndexOf(close);
  if (end < start) {
    throw new Error(`Unbalanced JSON in model output:\n${raw.slice(0, 400)}`);
  }

  try {
    return JSON.parse(text.slice(start, end + 1)) as T;
  } catch (err) {
    throw new Error(`Could not parse JSON from model output (${(err as Error).message}):\n${text.slice(start, start + 400)}`);
  }
}
