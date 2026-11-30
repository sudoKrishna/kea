import { config } from "./config.js";
import { EvaluationDatabase } from "./db/database.js";
import { createApp } from "./app.js";

const database = new EvaluationDatabase(config.databaseUrl);
const app = createApp(database);
const server = app.listen(config.port, config.host, () => {
  console.info("Kea backend listening at http://" + config.host + ":" + config.port);
});

server.on("error", (error: Error) => {
  console.error("Kea backend failed to start", error.message);
  void database.close();
  process.exitCode = 1;
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    server.close((error) => {
      void database.close().then(() => {
        if (error) {
          console.error("Failed to close the HTTP server cleanly", error.message);
          process.exitCode = 1;
        }
      });
    });
  });
}
