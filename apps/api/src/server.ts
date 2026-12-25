import { buildApp } from "./app.js";
import { loadAppConfig } from "./config/env.js";

async function main(): Promise<void> {
  const config = loadAppConfig();
  const app = await buildApp({ config });

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, "Shutting down Twiggy Genie API server...");
    await app.close();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await app.listen({ host: config.host, port: config.port });
  app.log.info(
    `Twiggy Genie API listening at http://${config.host}:${config.port}` +
      (config.enableSwagger ? " (Swagger UI: /docs)" : ""),
  );
}

main().catch((err) => {
  console.error("Failed to start Twiggy Genie API:", err);
  process.exit(1);
});
