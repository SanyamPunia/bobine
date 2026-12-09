import fs from "node:fs"
import http from "node:http"
import path from "node:path"

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".map": "application/json",
  ".svg": "image/svg+xml",
  ".webm": "video/webm",
  ".vtt": "text/vtt",
}

/**
 * A static server with range requests. Chromium seeks a video with range
 * requests, so a server without them resets currentTime to 0.
 */
export function serve(root, port) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost")
    let file = path.join(root, decodeURIComponent(url.pathname))
    if (!file.startsWith(root)) {
      res.writeHead(403).end()
      return
    }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html")
    if (!fs.existsSync(file)) {
      res.writeHead(404).end()
      return
    }
    const size = fs.statSync(file).size
    const headers = { "content-type": types[path.extname(file)] ?? "application/octet-stream", "accept-ranges": "bytes" }
    const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? "")
    if (range) {
      const start = range[1] ? Number(range[1]) : 0
      const end = range[2] ? Number(range[2]) : size - 1
      res.writeHead(206, { ...headers, "content-range": `bytes ${start}-${end}/${size}`, "content-length": end - start + 1 })
      fs.createReadStream(file, { start, end }).pipe(res)
      return
    }
    res.writeHead(200, { ...headers, "content-length": size })
    fs.createReadStream(file).pipe(res)
  })
  return new Promise((resolve) => server.listen(port, () => resolve(server)))
}
