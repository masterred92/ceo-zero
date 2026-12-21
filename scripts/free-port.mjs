import net from "node:net";

const start = Number(process.argv[2] ?? 5173);
const host = "127.0.0.1";

function free(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => {
      server.close(() => resolve(true));
    });
    server.listen(port, host);
  });
}

let port = Number.isInteger(start) && start > 0 && start < 65535 ? start : 5173;
for (let attempt = 0; attempt < 20; attempt += 1) {
  if (await free(port)) {
    process.stdout.write(String(port));
    process.exit(0);
  }
  port += 1;
}
process.stderr.write("No free local port found near 5173.\n");
process.exit(1);
