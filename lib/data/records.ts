/**
 * Generic helpers to insert and update records in any collection.
 * They fill in the standard fields (id, createdBy, createdAt, updatedBy,
 * updatedAt, recordStatus) so the domain files don't repeat that work.
 *
 * Records are never deleted. Use setRecordStatus() to mark one as
 * "entered-in-error" or "archived".
 */
import type { BaseRecord, CollectionName, Database, ID, RecordOf, RecordStatus } from "@/lib/types";
import { newId } from "@/lib/utils/ids";
import { nowIso } from "@/lib/utils/time";
import { NotFoundError } from "./errors";
import { readCollection, writeCollection } from "./store";

/** Collections whose records carry the standard BaseRecord fields. */
type StandardCollection = Exclude<CollectionName, "auditEvents" | "breakGlassGrants">;

/** What a caller supplies when inserting: everything except the standard fields. */
export type NewRecord<K extends StandardCollection> = Omit<
  RecordOf<K>,
  "id" | "recordStatus" | "createdBy" | "createdAt" | "updatedBy" | "updatedAt"
> & { id?: ID };

/** Only records that have not been archived or entered in error. */
export function activeOnly<T extends BaseRecord>(rows: readonly T[]): T[] {
  return rows.filter((row) => row.recordStatus === "active");
}

export function listRecords<K extends CollectionName>(name: K): RecordOf<K>[] {
  return readCollection(name) as RecordOf<K>[];
}

export function findRecord<K extends CollectionName>(name: K, id: ID): RecordOf<K> | undefined {
  return listRecords(name).find((row) => (row as { id: ID }).id === id);
}

export function getRecord<K extends CollectionName>(name: K, id: ID): RecordOf<K> {
  const record = findRecord(name, id);
  if (!record) throw new NotFoundError(name, id);
  return record;
}

/** Add a new record and return it. */
export function insertRecord<K extends StandardCollection>(
  name: K,
  data: NewRecord<K>,
  actorId: ID,
  idPrefix: string,
): RecordOf<K> {
  const at = nowIso();
  const record = {
    ...data,
    id: data.id ?? newId(idPrefix),
    recordStatus: "active",
    createdBy: actorId,
    createdAt: at,
    updatedBy: actorId,
    updatedAt: at,
  } as RecordOf<K>;
  writeCollection(name, [...listRecords(name), record] as Database[K]);
  return record;
}

/** Change some fields on a record and return the new version. */
export function updateRecord<K extends StandardCollection>(
  name: K,
  id: ID,
  patch: Partial<RecordOf<K>>,
  actorId: ID,
): RecordOf<K> {
  let updated: RecordOf<K> | undefined;
  const rows = listRecords(name).map((row) => {
    if ((row as BaseRecord).id !== id) return row;
    // Make a new object instead of changing the old one, so React notices the change
    updated = { ...row, ...patch, id, updatedBy: actorId, updatedAt: nowIso() } as RecordOf<K>;
    return updated;
  });
  if (!updated) throw new NotFoundError(name, id);
  writeCollection(name, rows as Database[K]);
  return updated;
}

/** The "soft delete": mark a record as entered-in-error or archived. */
export function setRecordStatus<K extends StandardCollection>(
  name: K,
  id: ID,
  recordStatus: RecordStatus,
  actorId: ID,
): RecordOf<K> {
  return updateRecord(name, id, { recordStatus } as Partial<RecordOf<K>>, actorId);
}
