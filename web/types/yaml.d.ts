declare module '*.yaml' {
  const records: unknown;
  export default records;
}
// The clinical records in two parts (build/yaml-records.ts): the index, and the address of the prose.
declare module '*/neuropsychology.yaml?index' {
  const index: import('../src/lib/core/clinical/types.ts').ClinicalData;
  export default index;
}
declare module '*/neuropsychology.yaml?prose' {
  const url: string;
  export default url;
}
