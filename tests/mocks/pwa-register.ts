// Test stub for the virtual:pwa-register module. It must not register a service worker in tests.
export function registerSW(): (reload?: boolean) => Promise<void> {
  return async () => undefined;
}
