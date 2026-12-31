import { cpSync, watch } from "node:fs";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";

await import("./build.mjs");
const compiler = spawn(process.execPath, ["node_modules/typescript/bin/tsc", "--watch", "--preserveWatchOutput"], { stdio: "inherit" });
const assets = watch("public", () => cpSync("public", "dist", { recursive: true }));
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const root = resolve("dist");
const port = Number(process.env.PORT || 5173);
const server = createServer(async (request, response) => {
  try {
    const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    const file = resolve(root, "." + (path === "/" ? "/index.html" : path));
    if (!file.startsWith(root + sep)) throw new Error("Ruta inválida");
    const body = await readFile(file);
    response.writeHead(200, { "Content-Type": mime[extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" });
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
});
server.listen(port, "127.0.0.1", () => console.log("http://127.0.0.1:" + port));
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    compiler.kill();
    assets.close();
    server.close();
  });
}
