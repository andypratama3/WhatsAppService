const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, Browsers } = require('@whiskeysockets/baileys');
const qrcode = require('qrcode-terminal');
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const pino = require('pino');
const fetch = (...args) => import('node-fetch').then(({ default: fetch }) => fetch(...args));
require('dotenv').config();

const app = express();
app.use(cors());
app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ limit: '50mb', extended: true }));

let sock = null;
let isConnected = false;
let currentQR = null;
let reconnectAttempts = 0;
const MAX_RECONNECT_ATTEMPTS = 5;

const authDir = path.join(__dirname, '.wadata');
if (!fs.existsSync(authDir)) {
    fs.mkdirSync(authDir, { recursive: true });
}

const logger = pino({ level: 'silent' });

/* =====================================================
   CONNECT WHATSAPP (MAC OS FIX)
===================================================== */
async function connectToWhatsApp() {
    try {
        console.log('\n🔄 Connecting to WhatsApp...\n');

        const { state, saveCreds } = await useMultiFileAuthState(authDir);

        sock = makeWASocket({
            auth: state,
            browser: Browsers.macOS('Safari'),
            logger,
            generateHighQualityLinkPreview: true,
            retryRequestDelayMs: 10000,
            keepAliveIntervalMs: 15000,
            connectTimeoutMs: 30000,
            markOnlineOnConnect: false, // recommended for macOS
            syncFullHistory: false
        });

        /* =====================================================
           CONNECTION UPDATE
        ===================================================== */
        sock.ev.on('connection.update', async (update) => {
            const { connection, lastDisconnect, qr } = update;

            if (qr) {
                reconnectAttempts = 0;
                currentQR = qr;
                console.log('📌 QR Code Generated:\n');
                qrcode.generate(qr, { small: true });
                console.log('\n👉 Open: http://localhost:3000/qr.html\n');
            }

            if (connection === 'open') {
                reconnectAttempts = 0;
                isConnected = true;
                console.log('✅ WhatsApp Connected!');
                console.log(`👤 User: ${sock.user.id}\n`);
            }

            if (connection === 'connecting') {
                console.log('⏳ Connecting...');
            }

            if (connection === 'close') {
                isConnected = false;
                const reason = lastDisconnect?.error?.output?.statusCode;
                const errMsg = lastDisconnect?.error?.message;

                console.log(`\n🔥 Disconnected [${reason}]: ${errMsg}\n`);

                if (reason === 515 || reason === 401) {
                    console.log('⚠️ MacOS Connection Issue Detected\n');
                }

                if (reason === DisconnectReason.loggedOut) {
                    console.log('❌ Logged out. Scan QR code again.');
                    currentQR = null;
                    return;
                }

                if (reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
                    reconnectAttempts++;
                    const delay = Math.min(1000 * (2 ** reconnectAttempts), 30000);
                    console.log(`🔄 Reconnecting (attempt ${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS})`);
                    console.log(`⏱️ Waiting ${delay / 1000} seconds...\n`);
                    setTimeout(connectToWhatsApp, delay);
                } else {
                    console.log('\n❌ Max reconnection attempts reached.');
                    console.log('💡 Try these fixes:\n');
                    console.log('1. pm2 stop whatsapp-service');
                    console.log('2. rm -rf .wadata');
                    console.log('3. Logout WhatsApp Web dari HP');
                    console.log('4. Tunggu 2–3 menit');
                    console.log('5. pm2 start whatsapp-service\n');
                }
            }
        });

        /* =====================================================
           SAVE CREDENTIALS
        ===================================================== */
        sock.ev.on('creds.update', () => {
            console.log('💾 Credentials updated');
            saveCreds();
        });

    } catch (err) {
        console.log('❌ Fatal error:', err.message);
        console.log('Retrying in 5s...\n');
        setTimeout(connectToWhatsApp, 5000);
    }
}

/* =====================================================
   ROUTES
===================================================== */
app.get('/health', (req, res) => {
    res.json({
        status: 'OK',
        connected: isConnected,
        reconnectAttempts,
        maxAttempts: MAX_RECONNECT_ATTEMPTS
    });
});

app.get('/status', (req, res) => {
    res.json({
        success: true,
        connected: isConnected,
        user: isConnected ? sock.user : null,
        qrReady: !!currentQR
    });
});

app.get('/qr', (req, res) => {
    if (!currentQR) {
        return res.status(400).json({
            success: false,
            error: 'QR not generated',
            connected: isConnected
        });
    }
    res.json({ success: true, qr: currentQR });
});

/* =====================================================
   QR.HTML VIEW
===================================================== */
app.get('/qr.html', (req, res) => {
    res.send(`
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>WhatsApp QR Scanner</title>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>
    <style>
        body {
            display:flex; justify-content:center; align-items:center;
            min-height:100vh; background:#25D366; font-family:Arial
        }
        .box {
            background:white; padding:35px; border-radius:15px;
            text-align:center; width:350px;
        }
        .success { background:#d4edda; color:#155724; padding:10px; margin-top:15px; border-radius:8px; }
    </style>
</head>
<body>
    <div class="box">
        <h2>WhatsApp QR Scanner</h2>
        <div id="qr"></div>
        <div id="status">Loading...</div>
    </div>

<script>
function loadQR() {
    fetch('/qr').then(r => r.json()).then(d => {
        if (d.success) {
            new QRCode(document.getElementById("qr"), d.qr);
            document.getElementById("status").innerHTML = "Ready to scan!";
            document.getElementById("status").className = "success";
            watchConnect();
        } else setTimeout(loadQR, 500);
    });
}

function watchConnect() {
    let t = setInterval(() => {
        fetch('/status').then(r => r.json()).then(s => {
            if (s.connected) {
                clearInterval(t);
                document.getElementById("status").innerHTML = "Connected!";
                document.getElementById("status").className = "success";
            }
        });
    }, 1000);
}

loadQR();
</script>
</body>
</html>`);
});

/* =====================================================
   SEND TEXT
===================================================== */
app.post('/send-message', async (req, res) => {
    if (!isConnected) return res.status(503).json({ success: false, error: 'WhatsApp not connected' });

    let { phone, message } = req.body;
    phone = phone.replace(/\D/g, '');
    if (!phone.startsWith('62')) phone = phone.startsWith('0') ? '62' + phone.substring(1) : '62' + phone;

    try {
        const jid = `${phone}@s.whatsapp.net`;
        const result = await sock.sendMessage(jid, { text: message });
        res.json({ success: true, messageId: result.key.id });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

/* =====================================================
   SEND IMAGE
===================================================== */
app.post('/send-image', async (req, res) => {
    if (!isConnected) return res.status(503).json({ success: false, error: 'WhatsApp not connected' });

    let { phone, message, imageUrl } = req.body;
    phone = phone.replace(/\D/g, '');
    if (!phone.startsWith('62')) phone = phone.startsWith('0') ? '62' + phone.substring(1) : '62' + phone;

    try {
        const response = await fetch(imageUrl);
        const buffer = await response.buffer();
        const jid = `${phone}@s.whatsapp.net`;

        const result = await sock.sendMessage(jid, {
            image: buffer,
            caption: message
        });

        res.json({ success: true, messageId: result.key.id });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

/* =====================================================
   START SERVER
===================================================== */
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`\n🚀 Server running at http://localhost:${PORT}\n`);
    connectToWhatsApp();
});

process.on('SIGINT', () => {
    console.log('\n🛑 Shutting down...\n');
    process.exit(0);
});
