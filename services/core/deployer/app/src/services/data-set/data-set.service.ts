import { readdir, readFile } from 'fs/promises';
import { join } from 'path';
import { BadRequestError, InternalServerError } from '@spalx/rest-pkg';
import { logger } from '@spalx/common-loggers-pkg';

import { errorMessage } from '@/common/error-message';
import sandboxConfig from '@/config/sandbox.config';
import { DATA_SETS_DIR } from '@/constants/container-path.constants';
import { DATA_SET_ABOUT_FILE } from '@/constants/data-set.constants';
import { DataSetDTO } from '@/dto/data-set.dto';
import { dataSetAboutSchema, dataSetNameSchema } from '@/validators/data-set.schema';

class DataSetService {
  // Read on every use, so a data set added to the server needs no restart.
  async getDataSets(): Promise<DataSetDTO[]> {
    if (sandboxConfig.data_dir === null) {
      return [];
    }

    const dataSets = await Promise.all((await this.listDirectories()).map((name) => this.read(name)));
    return dataSets.filter((dataSet) => dataSet !== null).sort((a, b) => a.title.localeCompare(b.title));
  }

  // Where a data set is on the server. Refuses one that is not offered.
  async resolveDirectory(name: string | null): Promise<string | null> {
    if (name === null) {
      return null;
    }

    const dataDir = sandboxConfig.data_dir;
    const isOffered = (await this.getDataSets()).some((dataSet) => dataSet.name === name);
    if (dataDir === null || !isOffered) {
      throw new BadRequestError(`There is no data set named ${name}`);
    }
    return join(dataDir, name);
  }

  private async listDirectories(): Promise<string[]> {
    try {
      const entries = await readdir(DATA_SETS_DIR, { withFileTypes: true });
      return entries.filter((entry) => entry.isDirectory()).map(({ name }) => name);
    } catch (error) {
      logger.error('The data sets could not be read', { error: errorMessage(error) });
      throw new InternalServerError('The data sets could not be read');
    }
  }

  private async read(directory: string): Promise<DataSetDTO | null> {
    try {
      const name = dataSetNameSchema.parse(directory);
      const about = await readFile(join(DATA_SETS_DIR, name, DATA_SET_ABOUT_FILE), 'utf8');
      return { name, ...dataSetAboutSchema.parse(JSON.parse(about)) };
    } catch (error) {
      logger.warn('A data set is left out', { directory, error: errorMessage(error) });
      return null;
    }
  }
}

export default new DataSetService();
