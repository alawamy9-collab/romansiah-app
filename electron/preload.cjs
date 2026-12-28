const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('romansiahDesktop', Object.freeze({
  isDesktop: true,
  platform: process.platform
}));
