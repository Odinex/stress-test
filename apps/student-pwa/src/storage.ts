export interface CookieLessStorage {
  getSessionToken(): string | null;
  setSessionToken(token: string): void;
  clearSessionToken(): void;
}

export function createCookieLessStorage(): CookieLessStorage {
  const KEY = "kbnp_session_token";
  return {
    getSessionToken: () => sessionStorage.getItem(KEY),
    setSessionToken: (token) => {
      sessionStorage.setItem(KEY, token);
    },
    clearSessionToken: () => {
      sessionStorage.removeItem(KEY);
    },
  };
}
