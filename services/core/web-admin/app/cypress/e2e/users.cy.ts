import { apiUrl, byTestId, dashboardHas, signedInAs } from '../support/commands';
import { admin, member } from '../support/fixtures';

describe('Users', () => {
  it('are managed by an administrator', () => {
    signedInAs(admin);
    dashboardHas([]);
    cy.intercept('GET', apiUrl('/users'), { body: { results: [admin, member] } });
    cy.visit('/');
    cy.get(byTestId('main-nav')).contains('Users').click();
    cy.get(byTestId('user-row')).should('have.length', 2);

    cy.intercept('POST', apiUrl('/users'), {
      statusCode: 201,
      body: { id: 'user-3', name: 'Maya Regev', email: 'maya@example.test', is_admin: false },
    }).as('create');
    cy.get(byTestId('add-user')).click();
    cy.get(byTestId('user-submit')).click();
    cy.get(byTestId('user-name-error')).should('be.visible');
    cy.get(byTestId('user-name')).type('Maya Regev');
    cy.get(byTestId('user-email')).type('Maya@Example.test');
    cy.get(byTestId('user-submit')).click();
    cy.wait('@create')
      .its('request.body')
      .should('deep.equal', { name: 'Maya Regev', email: 'maya@example.test', is_admin: false });
    cy.get(byTestId('user-row')).should('have.length', 3);

    cy.intercept('DELETE', apiUrl('/users/user-1'), { statusCode: 204 }).as('remove');
    cy.contains(byTestId('user-row'), member.name).find(byTestId('remove-user')).click();
    cy.get(byTestId('confirm-dialog')).should('contain.text', 'all their sandboxes are destroyed');
    cy.get(byTestId('confirm')).click();
    cy.wait('@remove');
    cy.get(byTestId('user-row')).should('have.length', 2);
  });

  it('cannot remove themselves', () => {
    signedInAs(admin);
    cy.intercept('GET', apiUrl('/users'), { body: { results: [admin] } });
    cy.visit('/users');

    cy.get(byTestId('user-row')).should('contain.text', '(you)').find(byTestId('remove-user')).should('not.exist');
  });

  it('shows why a user was not added', () => {
    signedInAs(admin);
    cy.intercept('GET', apiUrl('/users'), { body: { results: [admin] } });
    cy.intercept('POST', apiUrl('/users'), { statusCode: 409, body: { message: 'This email address is in use' } });
    cy.visit('/users');
    cy.get(byTestId('add-user')).click();
    cy.get(byTestId('user-name')).should('have.focus').type('Dana Levi');
    cy.get(byTestId('user-email')).type('dana@example.test{enter}');

    cy.get(byTestId('dialog-error')).should('contain.text', 'This email address is in use');
  });

  it('are hidden from a member', () => {
    signedInAs(member);
    dashboardHas([]);
    cy.visit('/users');

    cy.location('pathname').should('eq', '/');
    cy.get(byTestId('main-nav')).should('not.exist');
  });
});
