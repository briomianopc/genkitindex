// proxy/proxy.js
const net = require("net");
const crypto = require("crypto");
const { WebSocketServer } = require("ws");
const { createWebSocketStream } = require("ws");

const UUID = process.env.UUID || "5efabea4-f6d4-91fd-b8f0-17e004c89c60";
const uuidHex = UUID.replace(/-/g, "");

// 直接使用 host，不做复杂 DNS
async function resolveHost(host) {
    return host;
}

function handleVLESS(ws, msg) {
    if (msg.length < 18) return false;

    const id = msg.slice(1, 17);
    const ok = id.every((v, i) => v === parseInt(uuidHex.substr(i * 2, 2), 16));
    if (!ok) return false;

    let i = msg[17] + 19;
    const port = msg.readUInt16BE(i); i += 2;
    const atyp = msg[i++];

    let host = "";
    if (atyp === 1) {
        host = msg.slice(i, i + 4).join(".");
        i += 4;
    } else if (atyp === 2) {
        const len = msg[i++];
        host = msg.slice(i, i + len).toString();
        i += len;
    } else {
        return false;
    }

    ws.send(new Uint8Array([0, 0]));

    const duplex = createWebSocketStream(ws);

    resolveHost(host).then(realHost => {
        const socket = net.connect({ host: realHost, port }, () => {
            socket.write(msg.slice(i));
            duplex.pipe(socket).pipe(duplex);
        });
        socket.on("error", () => ws.close());
    });

    return true;
}

function handleTrojan(ws, msg) {
    if (msg.length < 56) return false;

    const hash = msg.slice(0, 56).toString();
    const rightHash = crypto.createHash("sha224").update(UUID).digest("hex");
    if (hash !== rightHash) return false;

    let i = 58;
    const cmd = msg[i++];
    if (cmd !== 1) return false;

    const atyp = msg[i++];
    let host = "";
    if (atyp === 1) {
        host = msg.slice(i, i + 4).join(".");
        i += 4;
    } else if (atyp === 3) {
        const len = msg[i++];
        host = msg.slice(i, i + len).toString();
        i += len;
    } else {
        return false;
    }

    const port = msg.readUInt16BE(i);
    i += 2;

    const duplex = createWebSocketStream(ws);
    const socket = net.connect({ host, port }, () => {
        if (i < msg.length) socket.write(msg.slice(i));
        duplex.pipe(socket).pipe(duplex);
    });
    socket.on("error", () => ws.close());

    return true;
}

function attach(appServer) {
    // 🔥🔥 将代理绑定到 /laowang
    const wss = new WebSocketServer({
        noServer: true
    });

    wss.on("connection", ws => {
        ws.once("message", msg => {
            if (msg[0] === 0 && msg.length > 17) {
                if (!handleVLESS(ws, msg)) ws.close();
            } else {
                if (!handleTrojan(ws, msg)) ws.close();
            }
        });
    });

    appServer.on("upgrade", (req, socket, head) => {
        if (req.url === "/laowang") {   // ⭐路径绑定在这里
            wss.handleUpgrade(req, socket, head, ws => {
                wss.emit("connection", ws, req);
            });
        }
    });

    console.log("Proxy /laowang enabled.");
}

module.exports = { attach };
