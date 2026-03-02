const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR = path.resolve(__dirname, '..', 'data');
const FILE_PATH = path.join(DATA_DIR, 'rooms.json');

const DEFAULT_DATA = {
  setupByGuild: {},
  roomsByVoice: {}
};

function ensureFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (!fs.existsSync(FILE_PATH)) {
    fs.writeFileSync(FILE_PATH, JSON.stringify(DEFAULT_DATA, null, 2));
  }
}

function readData() {
  ensureFile();
  const raw = fs.readFileSync(FILE_PATH, 'utf8');
  try {
    return JSON.parse(raw);
  } catch {
    fs.writeFileSync(FILE_PATH, JSON.stringify(DEFAULT_DATA, null, 2));
    return structuredClone(DEFAULT_DATA);
  }
}

function writeData(nextData) {
  ensureFile();
  fs.writeFileSync(FILE_PATH, JSON.stringify(nextData, null, 2));
}

module.exports = {
  readData,
  writeData
};
