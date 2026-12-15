export interface CookieLessStorage {
  getSessionToken(): string | null;
  setSessionToken(token: string): void;
  clearSessionToken(): void;
  getSessionId(): string | null;
  setSessionId(sessionId: string): void;
  clearSessionId(): void;
}

export function createCookieLessStorage(): CookieLessStorage {
  const TOKEN_KEY = "kbnp_session_token";
  const SESSION_ID_KEY = "kbnp_session_id";
  return {
    getSessionToken: () => sessionStorage.getItem(TOKEN_KEY),
    setSessionToken: (token) => {
      sessionStorage.setItem(TOKEN_KEY, token);
    },
    clearSessionToken: () => {
      sessionStorage.removeItem(TOKEN_KEY);
    },
    getSessionId: () => sessionStorage.getItem(SESSION_ID_KEY),
    setSessionId: (sessionId) => {
      sessionStorage.setItem(SESSION_ID_KEY, sessionId);
    },
    clearSessionId: () => {
      sessionStorage.removeItem(SESSION_ID_KEY);
    },
  };
}
