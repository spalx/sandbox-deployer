import {
  apiUrl,
  byTestId,
  chooseAction,
  dashboardHas,
  sandboxPageHas,
  serverHas,
  signedInAs,
} from '../support/commands';
import { branches, dataSets, minutesAgo, othersSandbox, sandbox } from '../support/fixtures';
import { serverSends } from '../support/socket';

const TICKET_URL = 'https://sbx-k3v9x2ab.sandboxes.test/__sandbox/enter?ticket=ticket-1';

function stubTab() {
  const tab = {
    opener: {} as unknown,
    document: { title: '' },
    location: { replace: cy.stub().as('goTo') },
    close: cy.stub().as('closeTab'),
  };
  cy.window().then((win) => {
    cy.stub(win, 'open').as('openTab').returns(tab);
  });
  return tab;
}

describe('Open a sandbox', () => {
  beforeEach(() => {
    signedInAs();
    dashboardHas([sandbox()]);
    cy.visit('/');
    cy.get(byTestId('open-sandbox')).should('be.visible');
  });

  it('opens a tab that cannot reach the dashboard, then goes to the ticket address', () => {
    cy.intercept('POST', apiUrl('/sandboxes/sandbox-1/tickets'), { statusCode: 201, body: { url: TICKET_URL } });
    const tab = stubTab();

    cy.get(byTestId('open-sandbox')).click();

    cy.get('@openTab').should('have.been.calledOnceWith', 'about:blank', '_blank');
    cy.get('@goTo')
      .should('have.been.calledOnceWith', TICKET_URL)
      .then(() => expect(tab.opener).to.eq(null));
  });

  it('follows only http and https addresses', () => {
    cy.intercept('POST', apiUrl('/sandboxes/sandbox-1/tickets'), {
      statusCode: 201,
      body: { url: 'javascript:alert(1)' },
    });
    stubTab();

    cy.get(byTestId('open-sandbox')).click();

    cy.get('@closeTab').should('have.been.calledOnce');
    cy.get('@goTo').should('not.have.been.called');
    cy.contains('[role=alert]', 'The sandbox was not opened');
  });

  it('closes the tab and says why when the ticket is refused', () => {
    cy.intercept('POST', apiUrl('/sandboxes/sandbox-1/tickets'), {
      statusCode: 409,
      body: { message: 'The sandbox is not running' },
    });
    stubTab();

    cy.get(byTestId('open-sandbox')).click();

    cy.get('@closeTab').should('have.been.calledOnce');
    cy.contains('[role=alert]', 'The sandbox is not running');
  });
});

describe("Change one's own sandbox", () => {
  beforeEach(() => {
    signedInAs();
    dashboardHas([sandbox()]);
    cy.intercept('GET', apiUrl('/branches'), { body: branches });
    cy.visit('/');
  });

  it('switches to another branch after warning about the data', () => {
    cy.intercept('POST', apiUrl('/sandboxes/sandbox-1/deployments'), {
      statusCode: 202,
      body: sandbox({ branch: 'release-2.4.0', status: 'queued', commit: null, updated_at: minutesAgo(0) }),
    }).as('deploy');
    chooseAction('Switch branch');

    cy.get(byTestId('data-warning')).should('contain.text', 'data will be deleted and it starts clean');
    cy.get(byTestId('data-set-select')).should('not.exist');
    cy.get(byTestId('branch-select')).should('contain.text', 'main').click();
    cy.contains(byTestId('branch-option'), 'release-2.4.0').click();
    cy.get(byTestId('confirm')).should('contain.text', 'Delete data and switch').click();

    cy.wait('@deploy').its('request.body').should('deep.equal', { branch: 'release-2.4.0' });
    cy.get(byTestId('confirm-dialog')).should('not.exist');
    cy.get(byTestId('sandbox-status')).should('contain.text', 'Queued');
    cy.get(byTestId('sandbox-branch')).should('have.text', 'release-2.4.0');
  });

  it('redeploys the latest commit without naming a branch', () => {
    cy.intercept('POST', apiUrl('/sandboxes/sandbox-1/deployments'), {
      statusCode: 202,
      body: sandbox({ status: 'queued', updated_at: minutesAgo(0) }),
    }).as('deploy');
    chooseAction('Redeploy the latest commit');

    cy.get(byTestId('data-warning')).should('be.visible');
    cy.get(byTestId('confirm')).click();

    cy.wait('@deploy').its('request.body').should('deep.equal', {});
  });

  it('explains a switch refused because the sandbox is already being changed', () => {
    cy.intercept('POST', apiUrl('/sandboxes/sandbox-1/deployments'), { statusCode: 409, body: { message: 'Busy' } });
    cy.intercept('GET', apiUrl('/sandboxes/sandbox-1'), { body: sandbox() });
    chooseAction('Redeploy the latest commit');
    cy.get(byTestId('confirm')).click();

    cy.get(byTestId('dialog-error')).should('contain.text', 'already being changed');
  });

  it('changes the visibility', () => {
    cy.intercept('PUT', apiUrl('/sandboxes/sandbox-1'), {
      body: sandbox({ is_public: true, updated_at: minutesAgo(0) }),
    }).as('update');
    cy.get(byTestId('visibility')).find('input').should('not.be.checked').click();

    cy.wait('@update').its('request.body').should('deep.equal', { is_public: true });
    cy.get(byTestId('visibility')).find('input').should('be.checked');
  });

  it('keeps the visibility when the change fails', () => {
    cy.intercept('PUT', apiUrl('/sandboxes/sandbox-1'), { statusCode: 500, body: {} });
    cy.get(byTestId('visibility')).find('input').click();

    cy.contains('[role=alert]', 'The visibility was not changed');
    cy.get(byTestId('visibility')).find('input').should('not.be.checked');
  });

  it('destroys it after a confirmation, and drops it once it is removed', () => {
    cy.intercept('DELETE', apiUrl('/sandboxes/sandbox-1'), {
      statusCode: 202,
      body: sandbox({ status: 'destroying', updated_at: minutesAgo(0) }),
    }).as('destroy');
    chooseAction('Destroy');
    cy.get(byTestId('confirm-dialog')).should('contain.text', 'cannot be undone');
    cy.get(byTestId('confirm')).click();

    cy.wait('@destroy');
    cy.get(byTestId('sandbox-status')).should('contain.text', 'Destroying');
    cy.get(byTestId('open-sandbox')).should('not.exist');
    cy.get(byTestId('more-actions')).should('not.exist');

    serverSends('sandbox.removed', { id: 'sandbox-1' });
    cy.get(byTestId('own-empty')).should('be.visible');
  });
});

describe("Change the data of one's own sandbox", () => {
  const withData = sandbox({ data_set: 'large-shop' });

  function pickData(title: string) {
    cy.get(byTestId('data-set-select')).click();
    cy.contains(byTestId('data-set-option'), title).click();
  }

  beforeEach(() => {
    signedInAs();
    serverHas(dataSets);
    dashboardHas([withData]);
    cy.intercept('GET', apiUrl('/branches'), { body: branches });
    cy.intercept('POST', apiUrl('/sandboxes/sandbox-1/deployments'), {
      statusCode: 202,
      body: { ...withData, data_set: 'small-shop', status: 'queued', updated_at: minutesAgo(0) },
    }).as('deploy');
    cy.visit('/');
  });

  it('keeps it when only the branch is switched', () => {
    chooseAction('Switch branch');
    cy.get(byTestId('data-set-select')).should('contain.text', 'Large shop');
    cy.get(byTestId('data-set-description')).should('contain.text', 'A year of orders');
    cy.get(byTestId('data-warning')).should('contain.text', 'starts from “Large shop”');
    cy.get(byTestId('branch-select')).click();
    cy.contains(byTestId('branch-option'), 'release-2.4.0').click();
    cy.get(byTestId('confirm')).click();

    cy.wait('@deploy').its('request.body').should('deep.equal', { branch: 'release-2.4.0' });
  });

  it('changes to another data set on the same branch', () => {
    chooseAction('Switch branch');
    cy.get(byTestId('branch-select')).should('contain.text', 'main');
    pickData('Small shop');
    cy.get(byTestId('confirm')).should('contain.text', 'Delete data and redeploy').click();

    cy.wait('@deploy').its('request.body').should('deep.equal', { data_set: 'small-shop' });
    cy.get(byTestId('sandbox-data-set')).should('contain.text', 'Small shop');
  });

  it('changes to an empty start', () => {
    chooseAction('Switch branch');
    pickData('Empty');
    cy.get(byTestId('data-warning')).should('contain.text', 'starts clean');
    cy.get(byTestId('confirm')).should('be.enabled').click();

    cy.wait('@deploy').its('request.body').should('deep.equal', { data_set: null });
  });

  it('says that the data set was removed, and takes another', () => {
    cy.intercept('POST', apiUrl('/sandboxes/sandbox-1/deployments'), {
      statusCode: 400,
      body: { message: 'There is no data set named large-shop' },
    });
    serverHas(dataSets.slice(1));
    chooseAction('Switch branch');
    cy.get(byTestId('data-set-select')).should('contain.text', 'Pick the starting data');
    cy.get(byTestId('confirm')).should('be.enabled').click();
    cy.get(byTestId('dialog-error')).should('contain.text', 'There is no data set named large-shop');

    cy.intercept('POST', apiUrl('/sandboxes/sandbox-1/deployments'), { statusCode: 202, body: withData }).as('again');
    pickData('Small shop');
    cy.get(byTestId('confirm')).click();
    cy.wait('@again').its('request.body').should('deep.equal', { data_set: 'small-shop' });
  });

  it('can start empty when the last data set was removed', () => {
    serverHas([]);
    chooseAction('Switch branch');
    cy.get(byTestId('data-set-select')).should('contain.text', 'Pick the starting data');
    pickData('Empty');
    cy.get(byTestId('confirm')).should('be.enabled').click();

    cy.wait('@deploy').its('request.body').should('deep.equal', { data_set: null });
  });
});

describe('A failed deployment', () => {
  const failed = sandbox({ status: 'failed', status_reason: 'The recipe exited with status 1' });

  it('shows the reason and the log, and can be retried', () => {
    signedInAs();
    sandboxPageHas(failed, { parts: [{ sequence: 1, text: 'npm error missing script: build\n' }] });
    cy.visit('/sandboxes/sandbox-1');

    cy.get(byTestId('status-reason')).should('contain.text', 'The recipe exited with status 1');
    cy.get(byTestId('log')).should('contain.text', 'missing script: build');
    cy.get(byTestId('open-sandbox')).should('not.exist');

    cy.intercept('POST', apiUrl('/sandboxes/sandbox-1/deployments'), {
      statusCode: 202,
      body: { ...failed, status: 'queued', status_reason: null, updated_at: minutesAgo(0) },
    }).as('retry');
    cy.intercept('GET', apiUrl('/sandboxes/sandbox-1/log*'), { body: { deployment_id: 'deployment-2', parts: [] } });
    cy.get(byTestId('retry-sandbox')).click();
    cy.get(byTestId('data-warning')).should('be.visible');
    cy.get(byTestId('confirm')).click();

    cy.wait('@retry').its('request.body').should('deep.equal', {});
    cy.get(byTestId('sandbox-status')).should('contain.text', 'Queued');
    cy.get(byTestId('log-empty')).should('contain.text', 'Waiting for the first line');
  });
});

describe('Log and notes', () => {
  function part(sequence: number, text: string) {
    return { sandbox_id: 'sandbox-1', deployment_id: 'deployment-1', sequence, text };
  }

  beforeEach(() => signedInAs());

  it('follows the live log in order, once each, until the reader scrolls up', () => {
    const parts = Array.from({ length: 60 }, (_, index) => ({ sequence: index + 1, text: `line ${index + 1}\n` }));
    sandboxPageHas(sandbox({ status: 'deploying' }), { parts });
    cy.visit('/sandboxes/sandbox-1');
    cy.contains(byTestId('log'), 'line 60');

    serverSends('sandbox.log', part(61, 'line 61\n'));
    serverSends('sandbox.log', part(61, 'line 61\n'));
    cy.get(byTestId('log')).should(($log) => {
      expect($log.text().match(/line 61/g)).to.have.length(1);
      expect($log[0].scrollHeight - $log[0].scrollTop - $log[0].clientHeight).to.be.lessThan(2);
    });

    cy.get(byTestId('log')).scrollTo('top');
    cy.get(byTestId('jump-to-end')).should('be.visible');
    serverSends('sandbox.log', part(62, 'line 62\n'));
    cy.contains(byTestId('log'), 'line 62').its('0.scrollTop').should('eq', 0);

    cy.get(byTestId('jump-to-end')).click();
    cy.get(byTestId('jump-to-end')).should('not.exist');
  });

  it('shows markup and addresses as plain text', () => {
    const text = '<img src=x onerror=alert(1)> https://elsewhere.test';
    sandboxPageHas(sandbox({ notes: text }), { parts: [{ sequence: 1, text }] });
    cy.visit('/sandboxes/sandbox-1');

    cy.get(byTestId('notes')).should('contain.text', text).find('img, a').should('not.exist');
    cy.get(byTestId('log')).should('contain.text', text).find('img, a').should('not.exist');
  });

  it('says so when the sandbox is removed or unknown', () => {
    sandboxPageHas(sandbox());
    cy.visit('/sandboxes/sandbox-1');
    cy.get(byTestId('sandbox-status')).should('be.visible');

    serverSends('sandbox.removed', { id: 'sandbox-1' });
    cy.get(byTestId('sandbox-gone')).should('contain.text', 'This sandbox is gone');

    cy.intercept('GET', apiUrl('/sandboxes/sandbox-1'), { statusCode: 404, body: { message: 'Not found' } });
    cy.reload();
    cy.get(byTestId('sandbox-gone')).should('contain.text', 'There is no such sandbox');
  });
});

describe("Another user's shared sandbox", () => {
  it('offers only open, log and notes', () => {
    signedInAs();
    const shared = othersSandbox({ notes: 'Sign in as demo' });
    dashboardHas([shared]);
    sandboxPageHas(shared);
    cy.visit('/');

    cy.get(byTestId('sandbox-row')).within(() => {
      cy.get(byTestId('open-sandbox')).should('be.visible');
      cy.get(byTestId('log-and-notes')).should('be.visible');
      cy.get(byTestId('more-actions')).should('not.exist');
      cy.get(byTestId('visibility')).should('not.exist');
      cy.get(byTestId('log-and-notes')).click();
    });

    cy.get(byTestId('notes')).should('contain.text', 'Sign in as demo');
    cy.get(byTestId('open-sandbox')).should('be.visible');
    cy.get(byTestId('more-actions')).should('not.exist');
    cy.get(byTestId('visibility')).should('not.exist');
  });

  it('cannot be retried when it failed', () => {
    signedInAs();
    dashboardHas([othersSandbox({ status: 'failed' })]);
    cy.visit('/');

    cy.get(byTestId('sandbox-row')).should('be.visible');
    cy.get(byTestId('retry-sandbox')).should('not.exist');
  });
});
