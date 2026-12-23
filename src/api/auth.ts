import type { AuthResult, ChangePasswordInput, RegisterInput, User } from "@/types/api";
import { tokenStore } from "@/auth/tokenStore";
import { getValidAccessToken, request } from "./client";

export const register = (input: RegisterInput) =>
  request<AuthResult>("/auth/register", { method: "POST", body: input, auth: false });

export const login = (email: string, password: string) =>
  request<AuthResult>("/auth/login", { method: "POST", body: { email, password }, auth: false });

/**
 * "Forgot password": asks for an emailed reset link. The answer is always `ok`, whether or not the email has an account –
 * the screen must never say which. The link opens a page of the web portal, where the new password is chosen.
 */
export const forgotPassword = (email: string) =>
  request<{ ok: true }>("/auth/forgot-password", { method: "POST", body: { email }, auth: false });

export const me = () => request<{ user: User }>("/auth/me");

export const logout = (refreshToken: string) =>
  request<{ ok: true }>("/auth/logout", { method: "POST", body: { refreshToken } });

/**
 * Ends this phone's session on the server. The access token is made fresh first: if logout itself got a 401, the
 * automatic refresh would rotate the refresh token and the retry would still name the old (already revoked) one,
 * leaving the new session alive on the server. Throws on network errors; the caller signs out locally anyway.
 */
export async function logoutCurrentSession(): Promise<void> {
  if (!(await getValidAccessToken())) return; // the session is already over
  const refreshToken = await tokenStore.getRefreshToken();
  if (refreshToken) await logout(refreshToken);
}

export const changePassword = (input: ChangePasswordInput, refreshToken: string | null) =>
  request<{ ok: true }>("/auth/change-password", {
    method: "POST",
    body: { ...input, ...(refreshToken ? { refreshToken } : {}) },
  });

// The refresh call itself lives in client.ts (refreshSession) because the client needs it to retry after a 401.
export { refreshSession as refresh } from "./client";
