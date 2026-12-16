interface ProvidedSocket {
  listeners(event: string): ((payload?: unknown) => void)[];
}

interface MountedApp {
  __vue_app__?: { _context: { provides: { socket?: ProvidedSocket } } };
}

function listenersFor(document: Document, event: string): ((payload?: unknown) => void)[] {
  const socket = (document.querySelector('#app') as MountedApp | null)?.__vue_app__?._context.provides.socket;
  return socket?.listeners(event) ?? [];
}

// Delivers `payload` to the page's listeners for `event`, as if the gateway had sent it. The specs run without a
// socket server. It reaches the socket through the mounted app, the way Vue's devtools find it.
export function serverSends(event: string, payload?: unknown): void {
  cy.document()
    .should((document) => {
      expect(listenersFor(document, event), `listeners for "${event}"`).to.have.length.greaterThan(0);
    })
    .then((document) => {
      listenersFor(document, event).forEach((listener) => listener(payload));
    });
}
