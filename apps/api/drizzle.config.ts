import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/modules/shared/database/schema.ts",
  out: "../../supabase/migrations",
  schemaFilter: ["app"],
  migrations: { prefix: "supabase" },
});
