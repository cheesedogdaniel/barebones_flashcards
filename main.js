const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

const DATA_DIR = app.isPackaged
  ? path.join(app.getPath('userData'), 'data')
  : path.join(__dirname, 'data');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR);
  }
}

function sanitizeName(name) {
  return name.replace(/[/\\:*?"<>|]/g, '_').trim();
}

function parseCSV(content) {
  const lines = content.split(/\r?\n/).filter(line => line.trim() !== '');
  if (lines.length === 0) {
    return { error: 'CSV file is empty' };
  }

  const header = lines[0].split(',').map(col => col.trim().toLowerCase());
  let qIndex = header.indexOf('question');
  let aIndex = header.indexOf('answer');

  if (qIndex === -1 || aIndex === -1) {
    qIndex = header.indexOf('front');
    aIndex = header.indexOf('back');
  }

  if (qIndex === -1 || aIndex === -1) {
    return { error: 'CSV must have "question"/"answer" or "front"/"back" columns in the header' };
  }

  const cards = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',');
    const question = (cols[qIndex] || '').trim();
    const answer = (cols[aIndex] || '').trim();
    if (question || answer) {
      cards.push({ question, answer });
    }
  }

  return { cards };
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1100,
    height: 700,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  win.loadFile('index.html');
}

app.whenReady().then(() => {
  ensureDataDir();

  ipcMain.handle('list-classes', () => {
    const entries = fs.readdirSync(DATA_DIR, { withFileTypes: true });
    return entries.filter(e => e.isDirectory()).map(e => e.name).sort();
  });

  ipcMain.handle('create-class', (_event, name) => {
    const safe = sanitizeName(name);
    if (!safe) return { error: 'Invalid class name' };
    const dirPath = path.join(DATA_DIR, safe);
    if (fs.existsSync(dirPath)) return { error: 'Class already exists' };
    fs.mkdirSync(dirPath);
    return { name: safe };
  });

  ipcMain.handle('list-decks', (_event, className) => {
    const dirPath = path.join(DATA_DIR, className);
    if (!fs.existsSync(dirPath)) return [];
    const entries = fs.readdirSync(dirPath);
    return entries.filter(f => f.toLowerCase().endsWith('.csv')).sort();
  });

  ipcMain.handle('import-deck', async (_event, className) => {
    const result = await dialog.showOpenDialog({
      title: 'Select a CSV deck',
      filters: [{ name: 'CSV Files', extensions: ['csv'] }],
      properties: ['openFile']
    });
    if (result.canceled || result.filePaths.length === 0) return null;

    const srcPath = result.filePaths[0];
    const fileName = path.basename(srcPath);
    const destPath = path.join(DATA_DIR, className, fileName);
    fs.copyFileSync(srcPath, destPath);
    return fileName;
  });

  ipcMain.handle('load-deck', (_event, className, deckName) => {
    const filePath = path.join(DATA_DIR, className, deckName);
    if (!fs.existsSync(filePath)) return { error: 'Deck file not found' };
    const content = fs.readFileSync(filePath, 'utf-8');
    return parseCSV(content);
  });

  ipcMain.handle('delete-class', (_event, className) => {
    const dirPath = path.join(DATA_DIR, className);
    if (!fs.existsSync(dirPath)) return { error: 'Class not found' };
    try {
      fs.rmSync(dirPath, { recursive: true });
      return { success: true };
    } catch (err) {
      return { error: `Failed to delete class: ${err.message}` };
    }
  });

  ipcMain.handle('delete-deck', (_event, className, deckName) => {
    const filePath = path.join(DATA_DIR, className, deckName);
    if (!fs.existsSync(filePath)) return { error: 'Deck not found' };
    try {
      fs.unlinkSync(filePath);
      return { success: true };
    } catch (err) {
      return { error: `Failed to delete deck: ${err.message}` };
    }
  });

  createWindow();
});

app.on('window-all-closed', () => {
  app.quit();
});
