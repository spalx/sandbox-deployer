// The names a service may sign with. A logged name that doesn't match is replaced, so a request can't write into the log.
export const SERVICE_NAME_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;
