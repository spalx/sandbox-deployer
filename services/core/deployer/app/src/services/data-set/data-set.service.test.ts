import { mkdtempSync } from 'fs';
import { mkdir, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { logger } from '@spalx/common-loggers-pkg';

import sandboxConfig from '@/config/sandbox.config';
import { DATA_SETS_DIR } from '@/constants/container-path.constants';
import dataSetService from './data-set.service';

jest.mock('@/config/sandbox.config', () => ({ __esModule: true, default: { data_dir: null } }));
jest.mock('@/constants/container-path.constants', () => ({ DATA_SETS_DIR: mkdtempSync(join(tmpdir(), 'data-sets-')) }));

const settings = sandboxConfig as { data_dir: string | null };
const LARGE = { title: 'Large shop', description: 'A year of orders' };
const SMALL = { title: 'A small shop', description: 'One of each product' };

async function add(name: string, about?: string): Promise<void> {
  await mkdir(join(DATA_SETS_DIR, name));
  if (about !== undefined) {
    await writeFile(join(DATA_SETS_DIR, name, 'about.json'), about);
  }
}

describe('DataSetService', () => {
  beforeEach(async () => {
    settings.data_dir = '/srv/data-sets';
    await mkdir(DATA_SETS_DIR, { recursive: true });
  });

  afterEach(async () => {
    await rm(DATA_SETS_DIR, { recursive: true, force: true });
  });

  describe('getDataSets', () => {
    it('should offer none without the setting', async () => {
      await add('large-shop', JSON.stringify(LARGE));
      settings.data_dir = null;

      await expect(dataSetService.getDataSets()).resolves.toEqual([]);
    });

    it('should offer none for an empty directory', async () => {
      await expect(dataSetService.getDataSets()).resolves.toEqual([]);
      expect(logger.warn).not.toHaveBeenCalled();
    });

    it('should offer several by title, without other files and fields', async () => {
      await add('large-shop', JSON.stringify({ ...LARGE, owner: 'nobody' }));
      await add('small-shop', JSON.stringify(SMALL));
      await writeFile(join(DATA_SETS_DIR, 'readme.txt'), 'text');

      await expect(dataSetService.getDataSets()).resolves.toEqual([
        { name: 'small-shop', ...SMALL },
        { name: 'large-shop', ...LARGE },
      ]);
      expect(logger.warn).not.toHaveBeenCalled();
    });

    it('should offer one that was added later', async () => {
      await dataSetService.getDataSets();
      await add('large-shop', JSON.stringify(LARGE));

      await expect(dataSetService.getDataSets()).resolves.toHaveLength(1);
    });

    it.each([
      ['has no about.json', 'broken', undefined],
      ['has one that is not JSON', 'broken', '{'],
      ['has one without a description', 'broken', JSON.stringify({ title: 'Broken' })],
      ['has one with a blank title', 'broken', JSON.stringify({ title: ' ', description: 'Broken' })],
      ['has a name that is not allowed', 'Broken_1', JSON.stringify(SMALL)],
      ['has a name that is too long', 'x'.repeat(51), JSON.stringify(SMALL)],
    ])('should leave out a directory that %s, with a warning', async (_name, directory, about) => {
      await add('large-shop', JSON.stringify(LARGE));
      await add(directory, about);

      await expect(dataSetService.getDataSets()).resolves.toEqual([{ name: 'large-shop', ...LARGE }]);
      expect(logger.warn).toHaveBeenCalledTimes(1);
      expect(logger.warn).toHaveBeenCalledWith('A data set is left out', {
        directory,
        error: expect.any(String),
      });
    });

    it('should report a directory that cannot be read', async () => {
      await rm(DATA_SETS_DIR, { recursive: true });

      await expect(dataSetService.getDataSets()).rejects.toMatchObject({
        code: 500,
        message: 'The data sets could not be read',
      });
      expect(logger.error).toHaveBeenCalledTimes(1);
    });
  });

  describe('resolveDirectory', () => {
    it('should give the path on the server', async () => {
      await add('large-shop', JSON.stringify(LARGE));

      await expect(dataSetService.resolveDirectory('large-shop')).resolves.toBe('/srv/data-sets/large-shop');
    });

    it('should give none for an empty start, without reading the data sets', async () => {
      await rm(DATA_SETS_DIR, { recursive: true });

      await expect(dataSetService.resolveDirectory(null)).resolves.toBeNull();
    });

    it('should refuse an unknown one with 400', async () => {
      await add('large-shop', JSON.stringify(LARGE));

      await expect(dataSetService.resolveDirectory('typo')).rejects.toMatchObject({
        code: 400,
        message: 'There is no data set named typo',
      });
    });

    it('should refuse any with 400 without the setting', async () => {
      settings.data_dir = null;

      await expect(dataSetService.resolveDirectory('large-shop')).rejects.toMatchObject({ code: 400 });
    });
  });
});
