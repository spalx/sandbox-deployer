export interface DataSetDTO {
  name: string;
  title: string;
  description: string;
  requires: string[];
}

export interface DataSetsDTO {
  data_sets: DataSetDTO[];
}
