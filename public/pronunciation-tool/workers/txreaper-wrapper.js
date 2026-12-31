// Ensure Emscripten can resolve the wasm path relative to this worker file
self.Module = self.Module || {};
self.Module.locateFile = function(path, scriptDirectory) {
  return scriptDirectory + path; // keep default, but explicit
};
importScripts('txreaper.js');
