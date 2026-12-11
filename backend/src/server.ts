import { publicWorkspaceMode } from "./security/workspace-access.js";
import { config } from "./config.js";
import { disconnectDatabase } from "./db/database.js";
import { createApp } from "./app.js";

import { createJudges } from "./judges/providers.js";
import { attachPuzzleSocket } from "./puzzle/socket.js";

const judges = createJudges();
const app = createApp(judges);
const server = app.listen(config.port, config.host, () => {
  console.info(
    "Kea backend listening at http://" + config.host + ":" + config.port,
  );
});

const closePuzzleSocket = publicWorkspaceMode ? undefined : attachPuzzleSocket(server, judges);

server.on("error", (error: Error) => {
  console.error("Kea backend failed to start", error.message);
  void disconnectDatabase();
  process.exitCode = 1;
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    closePuzzleSocket?.();
    server.close((error) => {
      void disconnectDatabase().then(() => {
        if (error) {
          console.error(
            "Failed to close the HTTP server cleanly",
            error.message,
          );
          process.exitCode = 1;
        }
      });
    });
  });
}
