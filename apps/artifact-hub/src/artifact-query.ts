export interface ArtifactListFilters {
  type?: string;
  q?: string;
  status?: string;
  is_enabled?: boolean;
  limit: number;
  offset: number;
}

export function buildArtifactListQuery(filters: ArtifactListFilters): {
  text: string;
  values: Array<string | boolean | number>;
} {
  const values: Array<string | boolean | number> = [];
  let where = " WHERE 1=1";

  if (filters.type) {
    values.push(filters.type);
    where += ` AND type=$${values.length}`;
  }
  if (filters.status) {
    values.push(filters.status);
    where += ` AND status=$${values.length}`;
  }
  if (filters.is_enabled !== undefined) {
    values.push(filters.is_enabled);
    where += ` AND is_enabled=$${values.length}`;
  }
  if (filters.q) {
    values.push(`%${filters.q}%`);
    where += ` AND (name ILIKE $${values.length} OR description ILIKE $${values.length} OR slug ILIKE $${values.length})`;
  }

  values.push(filters.limit, filters.offset);
  return {
    text: `SELECT * FROM artifacts${where} ORDER BY updated_at DESC LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  };
}
