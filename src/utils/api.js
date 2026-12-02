// Fired when the server says this browser is no longer signed in (expired, signed out elsewhere, or revoked).
export const UNAUTHORIZED_EVENT = "ledgerai:unauthorized";

export async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    credentials: "same-origin",
    ...options,
  });

  const payload =
    response.status === 204
      ? null
      : await response.json().catch(() => null);

  if (!response.ok) {
    // Only session checks send these codes; a wrong password on the login form does not.
    if (response.status === 401 && ["SESSION_EXPIRED", "NOT_SIGNED_IN"].includes(payload?.code)) {
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT, { detail: { code: payload.code } }));
    }
    throw new Error(
      payload?.error || "The request could not be completed."
    );
  }

  return payload;
}
