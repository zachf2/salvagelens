export type AuthUser = {
  id: string;
  /** Raw Bearer access token (needed for auth.uid()-scoped RPCs). */
  accessToken: string;
};
