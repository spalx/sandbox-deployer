import { CorrelatedMessage } from '@spalx/transport-pkg';

abstract class BaseCommand {
  abstract execute(req: CorrelatedMessage): Promise<object>;
}

export default BaseCommand;
