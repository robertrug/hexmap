import {createReadStream, existsSync, statSync} from "node:fs";
import {createServer} from "node:http";
import {extname, join, normalize} from "node:path";

/** Serves the exported sample below /hexmap, like GitHub Pages. */
const root = join(import.meta.dirname, "../../demo/out");
const types: Record<string, string> = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".txt": "text/plain", ".ico": "image/x-icon"};

createServer((request, response) => {
    const {pathname} = new URL(request.url ?? "/", "http://localhost");
    const below = pathname.startsWith("/hexmap/") ? normalize(pathname.slice("/hexmap".length)) : null;
    const file = below && join(root, below.endsWith("/") ? `${below}index.html` : below);
    if (!file || !file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) return void response.writeHead(404).end();
    response.writeHead(200, {"content-type": types[extname(file)] ?? "application/octet-stream"});
    createReadStream(file).pipe(response);
}).listen(4173, "127.0.0.1");
