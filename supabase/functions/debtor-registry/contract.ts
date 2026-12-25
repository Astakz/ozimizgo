// Only this allowlist can reach the browser. No raw XML or party identifiers.
export type Subject = 'person' | 'company';
export type Search = { action: 'search'; kind: Subject; id: string; confirmed: true };
export type Availability = { action: 'availability' };
export type Proceeding = {
  number: string;
  started: string;
  ended: string;
  amount: string;
  officer: string;
  authorityRu: string;
  authorityKk: string;
  categoryRu: string;
  categoryKk: string;
  departmentRu: string;
  departmentKk: string;
  address: string;
  documentDate: string;
};
export type Report = {
  checkedAt: string;
  result: 'found' | 'no_match';
  rows: Proceeding[];
};

export function validSearch(input: unknown): input is Search {
  if (!input || typeof input !== 'object') return false;
  const body = input as Partial<Search>;
  return (
    body.action === 'search' &&
    body.confirmed === true &&
    (body.kind === 'person' || body.kind === 'company') &&
    typeof body.id === 'string' &&
    /^\d{12}$/.test(body.id) &&
    !/^(\d)\1{11}$/.test(body.id)
  );
}
