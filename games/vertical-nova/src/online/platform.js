export function createPlatform(
  bridge = globalThis.verticalNovaDesktop?.platform,
) {
  const listeners = new Set();
  const offline = {
    id: null,
    name: 'Offline',
    online: false,
    overlay: false,
    appId: null,
  };
  const platform = {
    status: offline,
    bridge,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    async refresh() {
      try {
        platform.status = (await bridge?.status()) || offline;
      } catch {
        platform.status = offline;
      }
      return platform.status;
    },
    dispose() {
      unsubscribe?.();
      bridge?.dispose?.();
      listeners.clear();
    },
  };
  const unsubscribe = bridge?.subscribe((event) => {
    for (const fn of listeners) fn(event);
  });
  return platform;
}
