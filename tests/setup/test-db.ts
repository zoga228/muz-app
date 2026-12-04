import { LOCAL_DB_PASSWORD, LOCAL_DB_PORT, LOCAL_DB_USER } from "../../scripts/local-db";

/** Отдельная база для автотестов: данные разработки тесты не трогают. */
export const TEST_DB_NAME = process.env.TEST_DB_NAME ?? "muz_test";
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  `postgresql://${LOCAL_DB_USER}:${LOCAL_DB_PASSWORD}@127.0.0.1:${LOCAL_DB_PORT}/${TEST_DB_NAME}`;
