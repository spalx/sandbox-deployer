import { apiUrl, byTestId, dashboardHas, sandboxPageHas, serverHas, signedInAs } from '../support/commands';
import { branches, capacity, dataSets, sandbox } from '../support/fixtures';

const queued = sandbox({ id: 'sandbox-5', status: 'queued', commit: null });

function openDialog() {
  cy.visit('/');
  cy.get(byTestId('deploy-sandbox')).click();
  cy.wait('@branches');
}

describe('Deploy a sandbox', () => {
  beforeEach(() => {
    signedInAs();
    dashboardHas([]);
    cy.intercept('GET', apiUrl('/branches'), { body: branches }).as('branches');
    sandboxPageHas(queued);
  });

  it('deploys the default branch, private, and shows the new sandbox', () => {
    cy.intercept('POST', apiUrl('/sandboxes'), { statusCode: 201, body: queued, delay: 300 }).as('create');
    openDialog();

    cy.get(byTestId('branch-select')).should('contain.text', 'main');
    cy.get(byTestId('deploy-public')).find('input').should('not.be.checked');
    cy.get(byTestId('deploy-dialog')).should('not.contain.text', 'Starting data');
    cy.get(byTestId('deploy-submit')).click();
    cy.get(byTestId('deploy-submit')).should('be.disabled');

    cy.wait('@create').its('request.body').should('deep.equal', { branch: 'main', is_public: false });
    cy.location('pathname').should('eq', '/sandboxes/sandbox-5');
    cy.get(byTestId('sandbox-status')).should('contain.text', 'Queued');
    cy.get(byTestId('progress-hint')).should('contain.text', 'can take many minutes');
    cy.get(byTestId('sandbox-data-set')).should('not.exist');
  });

  it('starts empty when there are data sets and none is chosen', () => {
    serverHas(dataSets);
    cy.intercept('POST', apiUrl('/sandboxes'), { statusCode: 201, body: queued }).as('create');
    openDialog();

    cy.get(byTestId('data-set-select')).should('contain.text', 'Empty');
    cy.get(byTestId('data-set-description')).should('not.exist');
    cy.get(byTestId('deploy-submit')).click();

    cy.wait('@create').its('request.body').should('deep.equal', { branch: 'main', is_public: false });
  });

  it('starts on the chosen data set, and shows its title', () => {
    const withData = { ...queued, data_set: 'large-shop' };
    serverHas(dataSets);
    sandboxPageHas(withData);
    cy.intercept('POST', apiUrl('/sandboxes'), { statusCode: 201, body: withData }).as('create');
    openDialog();

    cy.get(byTestId('data-set-select')).click();
    cy.get(byTestId('data-set-option')).should('have.length', 3);
    cy.contains(byTestId('data-set-option'), 'Large shop').click();
    cy.get(byTestId('data-set-description')).should('contain.text', 'A year of orders');
    cy.get(byTestId('deploy-submit')).click();

    cy.wait('@create')
      .its('request.body')
      .should('deep.equal', { branch: 'main', is_public: false, data_set: 'large-shop' });
    cy.get(byTestId('sandbox-data-set')).should('contain.text', 'Large shop');
  });

  it('deploys empty when the data sets cannot be loaded, and offers to load them again', () => {
    cy.intercept('GET', apiUrl('/data-sets'), { statusCode: 502, body: {} });
    cy.intercept('POST', apiUrl('/sandboxes'), { statusCode: 201, body: queued }).as('create');
    openDialog();
    cy.get(byTestId('data-sets-error')).should('be.visible');
    cy.get(byTestId('data-set-select')).should('not.exist');
    cy.get(byTestId('deploy-submit')).should('be.enabled');

    serverHas(dataSets);
    cy.get(byTestId('data-sets-error')).contains('button', 'Load again').click();
    cy.get(byTestId('data-set-select')).should('contain.text', 'Empty');
    cy.get(byTestId('data-sets-error')).should('not.exist');

    cy.get(byTestId('deploy-submit')).click();
    cy.wait('@create').its('request.body').should('deep.equal', { branch: 'main', is_public: false });
  });

  it('deploys a searched branch, visible to others', () => {
    cy.intercept('POST', apiUrl('/sandboxes'), { statusCode: 201, body: queued }).as('create');
    openDialog();

    cy.get(byTestId('branch-select')).click();
    cy.get('[role=searchbox]').should('have.focus').type('invoice');
    cy.get(byTestId('branch-option')).should('have.length', 1).click();
    cy.contains('label', 'Visible to other users').click();
    cy.get(byTestId('deploy-submit')).click();

    cy.wait('@create').its('request.body').should('deep.equal', { branch: 'feature/invoice-export', is_public: true });
  });

  it('works with the keyboard alone', () => {
    cy.intercept('POST', apiUrl('/sandboxes'), { statusCode: 201, body: queued }).as('create');
    openDialog();

    cy.get('#deploy-branch').focus().type('{downarrow}');
    cy.get('[role=searchbox]').should('have.focus').type('release');
    cy.get(byTestId('branch-option')).should('have.length', 1);
    cy.get('[role=searchbox]').type('{downarrow}{enter}');
    cy.get('#deploy-branch').should('contain.text', 'release-2.4.0');
    cy.get(byTestId('deploy-submit')).focus().click();

    cy.wait('@create').its('request.body.branch').should('eq', 'release-2.4.0');
  });

  it('explains that the last spot was just taken, and stays open', () => {
    cy.intercept('POST', apiUrl('/sandboxes'), { statusCode: 409, body: { message: 'No free spot' } }).as('create');
    openDialog();
    cy.intercept('GET', apiUrl('/capacity'), { body: capacity({ used: 3, free: 0 }) });

    cy.get(byTestId('deploy-submit')).click();
    cy.wait('@create');

    cy.get(byTestId('dialog-error')).should('contain.text', 'The last free spot was just taken');
    cy.get(byTestId('deploy-submit')).should('be.disabled');
    cy.get(byTestId('deploy-sandbox')).should('be.disabled');
  });

  it('offers to load the branches again when that failed', () => {
    cy.intercept('GET', apiUrl('/branches'), { statusCode: 502, body: {} }).as('branches');
    openDialog();
    cy.get(byTestId('branches-error')).should('be.visible');
    cy.get(byTestId('deploy-submit')).should('be.disabled');

    cy.intercept('GET', apiUrl('/branches'), { body: branches });
    cy.get(byTestId('branches-error')).contains('button', 'Load again').click();
    cy.get(byTestId('deploy-submit')).should('be.enabled');
  });
});
