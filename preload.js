const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  listClasses: () => ipcRenderer.invoke('list-classes'),
  createClass: (name) => ipcRenderer.invoke('create-class', name),
  listDecks: (className) => ipcRenderer.invoke('list-decks', className),
  importDeck: (className) => ipcRenderer.invoke('import-deck', className),
  loadDeck: (className, deckName) => ipcRenderer.invoke('load-deck', className, deckName),
  deleteClass: (className) => ipcRenderer.invoke('delete-class', className),
  deleteDeck: (className, deckName) => ipcRenderer.invoke('delete-deck', className, deckName)
});
