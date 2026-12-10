/** Ошибка клиента входа (Better Auth): статус ответа и код вида `EMAIL_NOT_VERIFIED`. */
export type AuthClientError = { status?: number; code?: string; message?: string } | null | undefined;

export type AuthErrorKind =
  | "invalidCredentials"
  | "emailNotVerified"
  | "tooManyAttempts"
  | "passwordTooShort"
  | "passwordTooLong"
  | "invalidEmail"
  | "invalidToken"
  | "unexpected";

/** Сводит ответ библиотеки входа к короткому списку причин, для которых у нас есть тексты. */
export function authErrorKind(error: AuthClientError): AuthErrorKind {
  if (!error) return "unexpected";
  if (error.status === 429) return "tooManyAttempts";
  switch (error.code) {
    case "EMAIL_NOT_VERIFIED":
      return "emailNotVerified";
    case "INVALID_EMAIL_OR_PASSWORD":
    case "INVALID_PASSWORD":
    case "USER_NOT_FOUND":
    case "CREDENTIAL_ACCOUNT_NOT_FOUND":
      return "invalidCredentials";
    case "PASSWORD_TOO_SHORT":
      return "passwordTooShort";
    case "PASSWORD_TOO_LONG":
      return "passwordTooLong";
    case "INVALID_EMAIL":
      return "invalidEmail";
    case "INVALID_TOKEN":
    case "TOKEN_EXPIRED":
      return "invalidToken";
    default:
      return error.status === 401 ? "invalidCredentials" : "unexpected";
  }
}

/** Та же проверка формата, что у сервера, но мягче: окончательное слово за сервером. */
export function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

/** Пароль длиннее этого библиотека входа не принимает. */
export const MAX_PASSWORD_LENGTH = 128;
