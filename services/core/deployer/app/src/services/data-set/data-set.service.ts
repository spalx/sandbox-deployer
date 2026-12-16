import { readdir, readFile } from 'fs/promises';
import { join } from 'path';
import { BadRequestError, InternalServerError } from '@spalx/rest-pkg';
import { logger } from '@spalx/common-loggers-pkg';

import { errorMessage } from '@/common/error-message';
import sandboxConfig from '@/config/sandbox.config';
import { DATA_SETS_DIR } from '@/constants/container-path.constants';
import { DATA_SET_ABOUT_FILE } from '@/constants/data-set.constants';
import { DataSetDTO } from '@/dto/data-set.dto';
import { DataSetMount } from '@/interfaces/docker.interface';
import { dataSetAboutSchema, dataSetNameSchema } from '@/validators/data-set.schema';

class DataSetService {
  // Read on every use, so a data set added to the server needs no restart.
  async getDataSets(): Promise<DataSetDTO[]> {
    if (sandboxConfig.data_dir === null) {
      return [];
    }

    const dataSets = await Promise.all((await this.listDirectories()).map((name) => this.read(name)));
    return this.withoutUnmetNeeds(dataSets.filter((dataSet) => dataSet !== null)).sort(
      (a, b) => Number(a.requires.length > 0) - Number(b.requires.length > 0) || a.title.localeCompare(b.title)
    );
  }

  // Where the data sets are on the server. Refuses one that is not offered, or that needs one that is not among them.
  async resolve(names: string[]): Promise<DataSetMount[]> {
    if (!names.length) {
      return [];
    }

    const dataDir = sandboxConfig.data_dir;
    const offered = await this.getDataSets();
    return names.map((name) => {
      const dataSet = offered.find((candidate) => candidate.name === name);
      if (dataDir === null || !dataSet) {
        throw new BadRequestError(`There is no data set named ${name}`);
      }
      const missing = dataSet.requires.find((required) => !names.includes(required));
      if (missing !== undefined) {
        throw new BadRequestError(`The data set ${name} needs ${missing}`);
      }
      return { name, directory: join(dataDir, name) };
    });
  }

  private withoutUnmetNeeds(dataSets: DataSetDTO[]): DataSetDTO[] {
    const names = new Set(dataSets.map(({ name }) => name));
    const isMet = ({ requires }: DataSetDTO): boolean => requires.every((required) => names.has(required));
    const unmet = dataSets.filter((dataSet) => !isMet(dataSet));
    for (const { name, requires } of unmet) {
      logger.warn('A data set is left out', { directory: name, error: `It needs ${requires.join(', ')}` });
    }
    // Leaving one out can leave another without what it needs.
    return unmet.length ? this.withoutUnmetNeeds(dataSets.filter(isMet)) : dataSets;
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
