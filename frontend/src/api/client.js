/**
 * Base HTTP client for talking to the backend API.
 *
 * Centralizes:
 *  - the API base URL (from env, never hardcoded)
 *  - consistent error extraction, matching the backend's error shape:
 *      { detail: string }                          -- business errors (404/409)
 *      { detail: string, errors: [...] }            -- validation errors (422)
 *  - JSON parsing and empty (204) response handling
 */
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

export class ApiError extends Error {
  constructor(message, status, fieldErrors = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

async function request(path, options = {}) {
  const url = `${API_BASE_URL}${path}`;
  let response;

  try {
    response = await fetch(url, {
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
      ...options,
    });
  } catch (networkErr) {
    throw new ApiError(
      "Could not reach the server. Check your connection and try again.",
      0
    );
  }

  if (response.status === 204) {
    return null;
  }

  let body = null;
  try {
    body = await response.json();
  } catch {
    // Non-JSON or empty body; fall through with body = null
  }

  if (!response.ok) {
    const detail = body?.detail || `Request failed with status ${response.status}.`;
    const fieldErrors = body?.errors || null;
    throw new ApiError(detail, response.status, fieldErrors);
  }

  return body;
}

export const api = {
  get: (path) => request(path, { method: "GET" }),
  post: (path, data) => request(path, { method: "POST", body: JSON.stringify(data) }),
  put: (path, data) => request(path, { method: "PUT", body: JSON.stringify(data) }),
  delete: (path) => request(path, { method: "DELETE" }),
};
