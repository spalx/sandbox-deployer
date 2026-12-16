import { Request } from 'express';
import { UnauthorizedError } from '@spalx/rest-pkg';

// A name sent twice is refused: a sandbox on a sibling address can add a cookie of the same name, and the two can't be
// told apart.
export function readCookie(req: Request, name: string): string | null {
  const values = (req.headers.cookie ?? '')
    .split(';')
    .map((pair) => pair.trim())
    .filter((pair) => pair.startsWith(`${name}=`))
    .map((pair) => pair.slice(name.length + 1));

  if (values.length > 1) {
    throw new UnauthorizedError(`The cookie ${name} was sent more than once`);
  }
  return values[0] || null;
}
