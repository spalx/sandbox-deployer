import type { IDataSet } from '@/types/sandbox';

// Adds a data set with everything it needs, however indirectly.
export function withDataSet(chosen: string[], name: string, dataSets: IDataSet[]): string[] {
  if (chosen.includes(name)) return chosen;

  const requires = dataSets.find((dataSet) => dataSet.name === name)?.requires ?? [];
  return requires.reduce((all, required) => withDataSet(all, required, dataSets), [...chosen, name]);
}

// Removes a data set with everything that needs it.
export function withoutDataSet(chosen: string[], name: string, dataSets: IDataSet[]): string[] {
  const dependents = dataSets.filter((dataSet) => chosen.includes(dataSet.name) && dataSet.requires.includes(name));
  const others = chosen.filter((other) => other !== name);
  return dependents.reduce((left, dependent) => withoutDataSet(left, dependent.name, dataSets), others);
}

export function isSameChoice(one: string[], other: string[]): boolean {
  return one.length === other.length && one.every((name) => other.includes(name));
}
