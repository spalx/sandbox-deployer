import { apiUrl, serverHas } from './commands';

// Registered first, so every stub a spec adds later wins over it.
beforeEach(() => {
  cy.intercept({ url: apiUrl('/**') }, (req) => {
    throw new Error(`Unstubbed API request: ${req.method} ${req.url.slice(apiUrl('').length)}`);
  });
  serverHas([]);
});
