// Polling can miss the first file in an empty Windows directory when its
// size and modification time stay unchanged. Use native route notifications
// by default. Chokidar still honors CHOKIDAR_USEPOLLING on network drives.
export const ROUTE_WATCH_OPTIONS = { ignoreInitial: true };

// Keep the existing Windows polling policy for other watchers.
export const CHOKIDAR_OPTIONS = {
  ignoreInitial: true,
  usePolling: process.platform === "win32",
};
