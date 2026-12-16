export const DEPENDENCY_RETRY_MS = 5_000;

// How the client packages report a call that never got an answer.
export const UNANSWERED_CALL_MESSAGES = ['There is no active transport', 'CircuitBreaker'];

export const UNAVAILABLE_MESSAGE = 'A service this request needs is not available. Try again shortly.';

export const NETWORK_ERROR_CODE = /^(ECONN|EHOST|ENET|ENOTFOUND|EAI_|ETIMEDOUT|EPIPE)/;
