import "dotenv/config";

export const config = {
  port: Number(process.env.PORT ?? 3001),
  jwtSecret: process.env.JWT_SECRET ?? "development-only-secret",
  supabaseUrl: process.env.SUPABASE_URL,
  supabaseKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  supabaseBucket: process.env.SUPABASE_BUCKET ?? "certificados",
  localUploadDir: process.env.LOCAL_UPLOAD_DIR ?? "./uploads",
  frontendOrigin: process.env.FRONTEND_ORIGIN,
  production: process.env.NODE_ENV === "production",
};

if (config.production) {
  if (!process.env.JWT_SECRET || config.jwtSecret.length < 32 || ["change-this-secret-in-production", "replace-with-a-random-secret-at-least-32-characters"].includes(config.jwtSecret)) {
    throw new Error("JWT_SECRET deve conter pelo menos 32 caracteres e não pode ser o valor de exemplo.");
  }
  if (!config.supabaseUrl || !config.supabaseKey || !config.frontendOrigin) {
    throw new Error("Configure SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY e FRONTEND_ORIGIN em produção.");
  }
}
if (Boolean(config.supabaseUrl) !== Boolean(config.supabaseKey)) {
  throw new Error("Configure SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY juntos.");
}
