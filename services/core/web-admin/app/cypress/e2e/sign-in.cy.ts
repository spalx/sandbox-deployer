import { apiUrl, byTestId, dashboardHas, signedInAs, signedOut } from '../support/commands';
import { member, sandbox } from '../support/fixtures';

function requestCode(email = 'dana@example.test') {
  cy.intercept('POST', apiUrl('/auth/authenticate'), { body: JSON.stringify('challenge-1') }).as('authenticate');
  cy.get(byTestId('sign-in-email')).type(email);
  cy.get(byTestId('sign-in-submit')).click();
  cy.wait('@authenticate');
}

function answerCode(reply: object) {
  cy.intercept('POST', apiUrl('/auth/token'), reply).as('token');
  cy.get(byTestId('sign-in-code')).type('123456{enter}');
  cy.wait('@token');
}

describe('Sign in', () => {
  beforeEach(signedOut);

  it('asks for a full email address before sending anything', () => {
    cy.intercept('POST', apiUrl('/auth/authenticate'), cy.spy().as('authenticate'));
    cy.visit('/sign-in');

    cy.get(byTestId('sign-in-submit')).click();
    cy.get(byTestId('email-error')).should('contain.text', 'Enter your email address');
    cy.get(byTestId('sign-in-email')).type('dana@example');
    cy.get(byTestId('sign-in-submit')).click();

    cy.get(byTestId('email-error')).should('contain.text', 'not a full email address');
    cy.get('@authenticate').should('not.have.been.called');
  });

  it('signs in with the emailed code, keeps the token out of storage and shows the dashboard', () => {
    cy.intercept('GET', apiUrl('/me'), { body: member }).as('me');
    dashboardHas([sandbox()]);
    cy.visit('/');
    cy.location('pathname').should('eq', '/sign-in');

    requestCode('Dana@Example.test');
    cy.get('@authenticate').its('request.body').should('deep.equal', { identity: 'dana@example.test' });
    cy.get(byTestId('sign-in-code')).should('have.focus');
    answerCode({ body: { access_token: 'token-1' } });

    cy.get('@token').its('request.body').should('deep.equal', { challenge_id: 'challenge-1', mfa_code: '123456' });
    cy.wait('@me').its('request.headers.authorization').should('eq', 'Bearer token-1');
    cy.location('pathname').should('eq', '/');
    cy.get(byTestId('sandbox-row')).should('have.length', 1);
    cy.window().then((win) => {
      expect(JSON.stringify({ ...win.localStorage, ...win.sessionStorage })).not.to.contain('token-1');
    });
  });

  it('says a wrong code is wrong or expired and stays on the page', () => {
    cy.visit('/sign-in');
    requestCode();
    answerCode({ statusCode: 401, body: { message: 'Invalid code' } });

    cy.get(byTestId('sign-in-error')).should('contain.text', 'wrong or has expired');
    cy.location('pathname').should('eq', '/sign-in');
  });

  it('explains a refusal after too many attempts', () => {
    cy.visit('/sign-in');
    requestCode();
    answerCode({ statusCode: 429, body: { message: 'Too Many Requests' } });

    cy.get(byTestId('sign-in-error')).should('contain.text', 'Wait a few minutes');
  });

  it('sends a new code after the wait, and signs in with its challenge', () => {
    cy.clock(Date.now(), ['Date', 'setInterval']);
    cy.visit('/sign-in');
    requestCode();
    cy.get(byTestId('resend-code')).should('be.disabled').and('contain.text', 'Send a new code in');

    cy.tick(31_000);
    cy.intercept('POST', apiUrl('/auth/authenticate'), { body: JSON.stringify('challenge-2') }).as('resend');
    cy.get(byTestId('resend-code')).should('be.enabled').click();
    cy.wait('@resend');
    cy.get(byTestId('code-resent')).should('contain.text', 'A new code is on its way');

    answerCode({ statusCode: 401, body: { message: 'Invalid code' } });
    cy.get('@token').its('request.body.challenge_id').should('eq', 'challenge-2');
  });

  it('returns to the page first asked for', () => {
    cy.intercept('GET', apiUrl('/me'), { body: member });
    cy.intercept('GET', apiUrl('/sandboxes/sandbox-1'), { body: sandbox() });
    cy.intercept('GET', apiUrl('/sandboxes/sandbox-1/log*'), { body: { deployment_id: 'deployment-1', parts: [] } });
    cy.visit('/sandboxes/sandbox-1');
    cy.location('search').should('eq', '?redirect=/sandboxes/sandbox-1');

    requestCode();
    answerCode({ body: { access_token: 'token-1' } });

    cy.location('pathname').should('eq', '/sandboxes/sandbox-1');
  });
});

describe('Session', () => {
  it('is restored from the cookie when the page loads', () => {
    signedInAs();
    dashboardHas([]);
    cy.visit('/');

    cy.wait('@sandboxes').its('request.headers.authorization').should('eq', 'Bearer token-1');
    cy.get(byTestId('account-menu')).should('contain.text', member.name);
  });

  it('refreshes once for several refused requests and repeats each of them', () => {
    let refreshes = 0;
    signedInAs();
    cy.intercept('POST', apiUrl('/auth/refresh'), (req) => {
      refreshes += 1;
      req.reply({ body: { access_token: `token-${refreshes}` }, delay: 50 });
    });
    const unlessFresh = (body: object) => (req: { headers: Record<string, unknown>; reply: (r: object) => void }) =>
      req.reply(req.headers.authorization === 'Bearer token-2' ? { body } : { statusCode: 401, body: {} });
    dashboardHas([]);
    cy.intercept('GET', apiUrl('/sandboxes'), unlessFresh({ results: [sandbox()] }));
    cy.visit('/');

    cy.get(byTestId('sandbox-row'))
      .should('have.length', 1)
      .then(() => expect(refreshes).to.eq(2));
  });

  it('that has expired leads to sign-in, says so, and comes back', () => {
    signedInAs();
    dashboardHas([sandbox()]);
    cy.visit('/');
    cy.get(byTestId('sandbox-row')).should('have.length', 1);

    signedOut();
    cy.intercept('GET', apiUrl('/sandboxes/sandbox-1'), { statusCode: 401, body: {} });
    cy.intercept('GET', apiUrl('/sandboxes/sandbox-1/log*'), { statusCode: 401, body: {} });
    cy.get(byTestId('log-and-notes')).click();

    cy.location('pathname').should('eq', '/sign-in');
    cy.location('search').should('eq', '?redirect=/sandboxes/sandbox-1');
    cy.get(byTestId('session-expired')).should('be.visible');
  });

  it('ends with sign out', () => {
    signedInAs();
    dashboardHas([]);
    cy.intercept('DELETE', apiUrl('/auth/token'), { statusCode: 204 }).as('signOut');
    cy.visit('/');

    cy.get(byTestId('account-menu')).click();
    cy.contains('[role=menuitem]', 'Sign out').click();

    cy.wait('@signOut');
    cy.location('pathname').should('eq', '/sign-in');
    cy.get(byTestId('session-expired')).should('not.exist');
  });

  it('is not thrown away when the server cannot be reached', () => {
    cy.intercept('POST', apiUrl('/auth/refresh'), { forceNetworkError: true });
    cy.visit('/');

    cy.get(byTestId('unreachable')).should('be.visible');
    cy.location('pathname').should('eq', '/');
  });
});
