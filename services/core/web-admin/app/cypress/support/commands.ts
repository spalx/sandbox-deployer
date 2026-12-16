import { capacity, member } from './fixtures';
import type { ICapacity } from '../../src/types/capacity';
import type { IDataSet, IDeploymentLog, ISandbox } from '../../src/types/sandbox';
import type { IUser } from '../../src/types/user';

export function apiUrl(path: string): string {
  return `${Cypress.expose('apiBaseUrl')}${path}`;
}

export function byTestId(id: string): string {
  return `[data-testid="${id}"]`;
}

// Signs in the way a returning user is: the refresh cookie gives a token when the page loads.
export function signedInAs(user: IUser = member): void {
  cy.intercept('POST', apiUrl('/auth/refresh'), { body: { access_token: 'token-1' } }).as('refresh');
  cy.intercept('GET', apiUrl('/me'), { body: user }).as('me');
}

// The checkbox of a data set, by its title.
export function dataSetBox(title: string) {
  return cy.contains(byTestId('data-set'), title).find('input');
}

export function serverHas(dataSets: IDataSet[]): void {
  cy.intercept('GET', apiUrl('/data-sets'), { body: { data_sets: dataSets } }).as('data-sets');
}

export function signedOut(): void {
  cy.intercept('POST', apiUrl('/auth/refresh'), { statusCode: 401, body: { message: 'Unauthorized' } }).as('refresh');
}

export function dashboardHas(sandboxes: ISandbox[], spots: Partial<ICapacity> = {}): void {
  cy.intercept('GET', apiUrl('/sandboxes'), { body: { results: sandboxes } }).as('sandboxes');
  cy.intercept('GET', apiUrl('/capacity'), { body: capacity(spots) }).as('capacity');
}

export function sandboxPageHas(sandbox: ISandbox, log: Partial<IDeploymentLog> = {}): void {
  cy.intercept('GET', apiUrl(`/sandboxes/${sandbox.id}`), { body: sandbox }).as('sandbox');
  cy.intercept('GET', apiUrl(`/sandboxes/${sandbox.id}/log*`), {
    body: { deployment_id: 'deployment-1', parts: [], ...log },
  }).as('log');
}

export function chooseAction(label: string): void {
  cy.get(byTestId('more-actions')).click();
  cy.contains('[role=menuitem]', label).click();
}
