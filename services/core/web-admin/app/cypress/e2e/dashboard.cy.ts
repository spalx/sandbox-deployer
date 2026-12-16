import { apiUrl, byTestId, dashboardHas, serverHas, signedInAs } from '../support/commands';
import { capacity, dataSets, minutesAgo, othersSandbox, sandbox } from '../support/fixtures';
import { serverSends } from '../support/socket';

describe('Dashboard', () => {
  beforeEach(() => signedInAs());

  it('shows the spots and the sandboxes, own before shared', () => {
    dashboardHas([othersSandbox(), sandbox({ updated_at: minutesAgo(5) })], { used: 2, free: 1 });
    cy.visit('/');

    cy.get(byTestId('spots-summary')).should('contain.text', '1 free').and('contain.text', '2 of 3 spots used');
    cy.get(byTestId('spots-yours')).should('have.text', '1');
    cy.get(byTestId('spots-others')).should('have.text', '1');
    cy.get(byTestId('limited-by')).should('not.exist');
    cy.get(byTestId('own-sandboxes')).within(() => {
      cy.get(byTestId('sandbox-branch')).should('have.text', 'main');
      cy.get(byTestId('sandbox-commit')).should('contain.text', 'a1b2c3d');
      cy.get(byTestId('sandbox-status')).should('contain.text', 'Running');
      cy.contains('Changed 5 minutes ago');
    });
    cy.get(byTestId('shared-sandboxes')).find(byTestId('sandbox-owner')).should('contain.text', 'Tamar Cohen');
  });

  it('shows the titles of the data a sandbox started on, and the name of data that was removed', () => {
    serverHas(dataSets);
    dashboardHas([sandbox({ data_sets: ['large-shop', 'small-shop'] }), othersSandbox({ data_sets: ['old-shop'] })]);
    cy.visit('/');

    cy.get(byTestId('own-sandboxes'))
      .find(byTestId('sandbox-data-sets'))
      .should('contain.text', 'Large shop and Small shop');
    cy.get(byTestId('shared-sandboxes')).find(byTestId('sandbox-data-sets')).should('contain.text', 'old-shop');
  });

  it('explains an empty dashboard', () => {
    dashboardHas([], { used: 0, free: 3 });
    cy.visit('/');

    cy.get(byTestId('own-empty')).should('contain.text', 'You have no sandbox yet');
    cy.get(byTestId('shared-empty')).should('be.visible');
    cy.get(byTestId('deploy-sandbox')).should('be.enabled');
  });

  it('says what limits the server', () => {
    dashboardHas([], { total: 2, used: 0, free: 2, maximum: 5, limited_by: 'memory' });
    cy.visit('/');

    cy.get(byTestId('limited-by')).should('contain.text', 'Memory is what limits').and('contain.text', '8 GB');
  });

  it('disables deploying with a reason when no spot is free', () => {
    dashboardHas([othersSandbox()], { used: 3, free: 0 });
    cy.visit('/');

    cy.get(byTestId('deploy-sandbox')).should('be.disabled').and('have.attr', 'aria-describedby', 'deploy-reason');
    cy.get(byTestId('deploy-reason')).should('contain.text', 'Every spot is in use');
  });

  it('shows a failed load and loads again on request', () => {
    dashboardHas([sandbox()]);
    cy.intercept('GET', apiUrl('/sandboxes'), { statusCode: 500, body: {} });
    cy.visit('/');
    cy.get(byTestId('sandboxes-error')).should('contain.text', 'Something went wrong on the server');

    cy.intercept('GET', apiUrl('/sandboxes'), { body: { results: [sandbox()] } });
    cy.get(byTestId('sandboxes-error')).contains('button', 'Load again').click();
    cy.get(byTestId('sandbox-row')).should('have.length', 1);
    cy.get(byTestId('sandboxes-error')).should('not.exist');
  });

  it('follows live updates without a reload', () => {
    const deploying = sandbox({ status: 'deploying', updated_at: minutesAgo(4) });
    dashboardHas([deploying, othersSandbox()], { used: 2, free: 1 });
    cy.visit('/');
    cy.get(byTestId('own-sandboxes')).find(byTestId('elapsed')).should('contain.text', '4:0');
    cy.get(byTestId('own-sandboxes')).find(byTestId('open-sandbox')).should('not.exist');

    serverSends('sandbox.changed', { ...deploying, status: 'running', updated_at: minutesAgo(0) });
    cy.get(byTestId('own-sandboxes')).find(byTestId('open-sandbox')).should('be.visible');
    cy.get(byTestId('elapsed')).should('not.exist');

    serverSends('sandbox.removed', { id: 'sandbox-9' });
    serverSends('capacity.changed', capacity({ used: 1, free: 2 }));
    cy.get(byTestId('shared-empty')).should('be.visible');
    cy.get(byTestId('spots-free')).should('have.text', '2');
  });

  it('loads everything again after a reconnection', () => {
    dashboardHas([]);
    cy.visit('/');
    cy.get(byTestId('own-empty')).should('be.visible');

    dashboardHas([sandbox()]);
    serverSends('connect');
    cy.get(byTestId('sandbox-row')).should('have.length', 1);
  });
});
