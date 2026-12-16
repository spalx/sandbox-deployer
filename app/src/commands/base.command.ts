import { ActionContext } from '@spalx/transport-pkg';

abstract class BaseCommand {
  abstract execute(data: object, context?: ActionContext): Promise<unknown>;
}

export default BaseCommand;
