/**
 * Deterministic prose cleanup applied to first-person application text (cover letters, answers,
 * recruiter email) and résumé prose. The em dash — and its cousins, the spaced en dash and the
 * double hyphen — is a well-known AI tell the author does not use; prompts alone don't reliably
 * suppress it, so we strip it here as a guaranteed net. Date ranges (résumé "dates" fields) are
 * never passed through this, so their en dash is preserved.
 */
export function stripEmDashes(text: string): string {
  return text
    .replace(/\s*(?:—|--)\s*/g, ", ") // em dash / double hyphen → comma
    .replace(/\s+–\s+/g, ", ") // spaced en dash used as a clause separator → comma
    .replace(/\s+,/g, ",") // tidy " ," left behind
    .replace(/,\s*,/g, ",") // collapse doubled commas
    .replace(/,(\s*[.;:])/g, "$1") // ", ." / ", ;" → drop the stray comma
    .replace(/ {2,}/g, " ")
    .trim();
}
