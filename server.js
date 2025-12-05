// server.js
const http = require("http");
const next = require("next");
const proxy = require("./proxy/proxy");

const dev = false;
const app = next({ dev });
const handle = app.getRequestHandler();

const PORT = process.env.PORT || 3000;

app.prepare().then(() => {
    const server = http.createServer((req, res) => {
        handle(req, res);
    });

    // 挂载你的代理到 /laowang
    proxy.attach(server);

    server.listen(PORT, () => {
        console.log("Next.js + Proxy server running on", PORT);
    });
});
