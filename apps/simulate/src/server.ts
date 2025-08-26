import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const root = path.join(process.cwd(), "tests/fixtures/dom");

const server = http.createServer((req, res) => {
  const requestPath = (req.url || "/").replace(/^\//, "") || "index.html";
  const file = path.join(root, requestPath);
  
  // Check if file exists, otherwise serve index.html
  const fileToServe = fs.existsSync(file) ? file : path.join(root, "index.html");
  
  try {
    const content = fs.readFileSync(fileToServe, "utf-8");
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(content);
  } catch (error) {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("File not found");
  }
});

const PORT = 5179;
server.listen(PORT, () => {
  console.log(`🌐 Test fixtures server running at http://localhost:${PORT}`);
  console.log(`📁 Serving files from: ${root}`);
});

process.on('SIGINT', () => {
  console.log('\n👋 Shutting down fixture server...');
  server.close(() => {
    process.exit(0);
  });
}); 