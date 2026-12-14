import { resolve } from "node:path";

const SUPABASE_CA_PATH = "prisma/supabase-root-ca-2021.crt";

export function databaseUrl(mode: "app" | "queue" | "migrate"): string | undefined {
  const supabase = process.env.SUPABASE_DATABASE_URL;
  if (!supabase) {
    return (mode !== "app" ? process.env.DATABASE_URL_UNPOOLED : undefined) || process.env.DATABASE_URL;
  }

  const url = new URL(supabase);
  const caPath = resolve(SUPABASE_CA_PATH);
  if (mode === "migrate") {
    url.searchParams.set("sslmode", "require");
    url.searchParams.set("sslaccept", "strict");
    url.searchParams.set("sslcert", caPath);
  } else {
    url.searchParams.set("sslmode", "verify-full");
    url.searchParams.set("sslrootcert", caPath);
  }
  return url.toString();
}
