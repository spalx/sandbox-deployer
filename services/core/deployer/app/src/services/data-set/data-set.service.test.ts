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
        { name: 'small-shop', ...SMALL, requires: [] },
        { name: 'large-shop', ...LARGE, requires: [] },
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
      ['needs something that is not a name', 'broken', JSON.stringify({ ...SMALL, requires: ['../recipe'] })],
      ['needs one that does not exist', 'broken', JSON.stringify({ ...SMALL, requires: ['large-shop', 'typo'] })],
      ['has a name that is not allowed', 'Broken_1', JSON.stringify(SMALL)],
      ['has a name that is too long', 'x'.repeat(51), JSON.stringify(SMALL)],
    ])('should leave out a directory that %s, with a warning', async (_name, directory, about) => {
      await add('large-shop', JSON.stringify(LARGE));
      await add(directory, about);

      await expect(dataSetService.getDataSets()).resolves.toEqual([{ name: 'large-shop', ...LARGE, requires: [] }]);
      expect(logger.warn).toHaveBeenCalledTimes(1);
      expect(logger.warn).toHaveBeenCalledWith('A data set is left out', {
        directory,
        error: expect.any(String),
      });
    });

    it('should offer those that need nothing first', async () => {
      await add(
        'reviews',
        JSON.stringify({ title: 'A lot of reviews', description: 'Text', requires: ['large-shop'] })
      );
      await add('large-shop', JSON.stringify(LARGE));

      const dataSets = await dataSetService.getDataSets();

      expect(dataSets.map(({ name, requires }) => [name, requires])).toEqual([
        ['large-shop', []],
        ['reviews', ['large-shop']],
      ]);
    });

    it('should leave out one that needs one that was left out', async () => {
      await add('large-shop', '{');
      await add('reviews', JSON.stringify({ ...SMALL, requires: ['large-shop'] }));
      await add('ratings', JSON.stringify({ ...SMALL, requires: ['reviews'] }));

      await expect(dataSetService.getDataSets()).resolves.toEqual([]);
      expect(logger.warn).toHaveBeenCalledWith('A data set is left out', {
        directory: 'ratings',
        error: 'It needs reviews',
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

  describe('resolve', () => {
    beforeEach(async () => {
      await add('large-shop', JSON.stringify(LARGE));
      await add('reviews', JSON.stringify({ ...SMALL, requires: ['large-shop'] }));
    });

    it('should give where each is on the server', async () => {
      await expect(dataSetService.resolve(['reviews', 'large-shop'])).resolves.toEqual([
        { name: 'reviews', directory: '/srv/data-sets/reviews' },
        { name: 'large-shop', directory: '/srv/data-sets/large-shop' },
      ]);
    });

    it('should give none for an empty start, without reading the data sets', async () => {
      await rm(DATA_SETS_DIR, { recursive: true });

      await expect(dataSetService.resolve([])).resolves.toEqual([]);
    });

    it.each([
      ['an unknown one', ['large-shop', 'typo'], 'There is no data set named typo'],
      ['one without what it needs', ['reviews'], 'The data set reviews needs large-shop'],
    ])('should refuse %s with 400', async (_name, names, message) => {
      await expect(dataSetService.resolve(names)).rejects.toMatchObject({ code: 400, message });
    });

    it('should refuse any with 400 without the setting', async () => {
      settings.data_dir = null;

      await expect(dataSetService.resolve(['large-shop'])).rejects.toMatchObject({ code: 400 });
    });
  });
});
