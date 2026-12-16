export interface DataSetDTO {
  name: string;
  title: string;
  description: string;
}

export interface DataSetsDTO {
  data_sets: DataSetDTO[];
}
