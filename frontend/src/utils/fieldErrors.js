/**
 * Maps a FastAPI/Pydantic 422 error payload (ApiError.fieldErrors, shaped
 * like [{ loc: ["body", "price"], msg: "..." }, ...]) into a flat
 * { fieldName: message } object that form components can key off of.
 */
export function mapFieldErrors(fieldErrors) {
  if (!fieldErrors || !Array.isArray(fieldErrors)) return {};
  const result = {};
  for (const err of fieldErrors) {
    const loc = err.loc || [];
    const fieldName = loc[loc.length - 1];
    if (fieldName && typeof fieldName === "string") {
      result[fieldName] = err.msg;
    }
  }
  return result;
}
