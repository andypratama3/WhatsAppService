const fs = require('fs');
const path = require('path');

const logDir = path.join(__dirname, 'logs');
if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir);
}

const logFile = path.join(logDir, `whatsapp-${new Date().toISOString().split('T')[0]}.log`);

const log = (level, message, data = {}) => {
    const timestamp = new Date().toISOString();
    const logMessage = `[${timestamp}] [${level}] ${message} ${JSON.stringify(data)}`;
    
    console.log(logMessage);
    fs.appendFileSync(logFile, logMessage + '\n');
};

module.exports = {
    info: (msg, data) => log('INFO', msg, data),
    error: (msg, data) => log('ERROR', msg, data),
    warn: (msg, data) => log('WARN', msg, data),
    debug: (msg, data) => log('DEBUG', msg, data),
};