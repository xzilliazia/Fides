import {
  AuthError,
  FunctionsHttpError,
  PostgrestError,
  StorageApiError,
  type AuthChangeEvent,
  type Session,
  type SupabaseClient,
  type User,
} from "@supabase/supabase-js";
import { Platform } from "react-native";
import type {
  Database,
  EquipmentLoanRow,
  EquipmentRow,
} from "../../src/services/database.types";
import { getSecureStoreMap } from "./fakeDevice";

const DEFAULT_TOKEN_EXPIRY_SECONDS = 3600;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_SUPABASE_URL = "https://fides-e2e.supabase.co";
const SECURE_STORE_CHUNK_SIZE = 1800;
const MAX_SECURE_STORE_CHUNKS = 128;
const KEY_SAFE_REGEX = /[^A-Za-z0-9._-]/g;
const ISO_TIMESTAMP_PREFIX_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;
const AUTH_STORAGE_KEY_PATTERN = /^sb-.*-auth-token(\.count|\.chunk\.\d+)?$/;

export type FakeLabDocumentCategory = "sop" | "panduan" | "praktikum";

export interface FakeUserPushTokenRow {
  id: string;
  user_id: string;
  expo_push_token: string;
  platform: string;
  updated_at: string;
}

export interface FakeUserNotificationRow {
  id: string;
  recipient_id: string;
  loan_id: string | null;
  event_type: string;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
  created_at: string;
  read_at: string | null;
  push_sent_at: string | null;
}

export interface FakeLabDocumentRow {
  id: string;
  title: string;
  category: FakeLabDocumentCategory;
  description: string | null;
  storage_path: string | null;
  external_url: string | null;
  file_name: string | null;
  mime_type: string | null;
  file_size_bytes: number | null;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface FakeUserRecord {
  id: string;
  email: string;
  password: string;
  emailConfirmed: boolean;
  app_metadata: Record<string, unknown>;
  user_metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface SeedUserInput {
  id?: string;
  email: string;
  password: string;
  fullName?: string;
  role?: "admin" | "user";
  emailConfirmed?: boolean;
  avatarUrl?: string;
  avatarUpdatedAt?: string;
  active?: boolean;
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
}

export interface FakeStoredObject {
  path: string;
  content: Uint8Array;
  contentType: string;
  updatedAt: string;
}

export interface DispatchedPushRecord {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  recipientId: string;
  notificationId?: string;
}

export interface FakeFunctionInvocation {
  name: string;
  body: unknown;
  calledAt: string;
}

export interface FakeSignOutCall {
  scope?: "global" | "local" | "others";
  calledAt: string;
}

export type AuthOperationName = "signIn" | "signUp" | "setSession" | "signOut" | "updateUser";

export interface FakeBackendFailures {
  tableErrors: Map<string, PostgrestError>;
  rpcErrors: Map<string, PostgrestError>;
  storageErrors: Map<string, StorageApiError>;
  functionErrors: Map<string, FunctionsHttpError>;
  authError: Partial<Record<AuthOperationName, AuthError>>;
}

export interface FakeBackendState {
  users: FakeUserRecord[];
  sessionsByAccessToken: Map<string, Session>;
  sessionsByRefreshToken: Map<string, Session>;
  expiredRefreshTokens: Set<string>;
  invalidatedAccessTokens: Set<string>;
  currentSession: Session | null;
  nextSignUpNeedsConfirmation: boolean;
  authListeners: Set<(event: AuthChangeEvent, session: Session | null) => void>;
  tables: {
    equipment: EquipmentRow[];
    equipment_loans: EquipmentLoanRow[];
    user_push_tokens: FakeUserPushTokenRow[];
    user_notifications: FakeUserNotificationRow[];
    lab_documents: FakeLabDocumentRow[];
  };
  storageBuckets: Map<string, Map<string, FakeStoredObject>>;
  functionInvocations: FakeFunctionInvocation[];
  dispatchedPushes: DispatchedPushRecord[];
  signOutCalls: FakeSignOutCall[];
  failures: FakeBackendFailures;
}

interface SupportedAuthStorage {
  getItem: (key: string) => Promise<string | null> | string | null;
  setItem: (key: string, value: string) => Promise<void> | void;
  removeItem: (key: string) => Promise<void> | void;
}

interface ClientCreateOptions {
  auth?: {
    storage?: SupportedAuthStorage;
  };
}

type TableName = keyof FakeBackendState["tables"];
type GenericRow = Record<string, unknown>;
type RowPredicate = (row: GenericRow) => boolean;

interface QueryResult {
  data: unknown;
  error: PostgrestError | null;
  count: number | null;
  status: number;
  statusText: string;
}

let idCounter = 1;
let tokenCounter = 1;
let configuredSupabaseUrl = DEFAULT_SUPABASE_URL;

function nextUuid(prefix: string): string {
  const suffix = String(idCounter++).padStart(12, "0");
  return `${prefix}-0000-4000-8000-${suffix}`;
}

function nextToken(kind: "access" | "refresh"): string {
  const seq = tokenCounter++;
  return `fake-${kind}-token-${seq}`;
}

function createInitialState(): FakeBackendState {
  const storageBuckets = new Map<string, Map<string, FakeStoredObject>>();
  storageBuckets.set("avatars", new Map());
  storageBuckets.set("lab-documents", new Map());

  return {
    users: [],
    sessionsByAccessToken: new Map(),
    sessionsByRefreshToken: new Map(),
    expiredRefreshTokens: new Set(),
    invalidatedAccessTokens: new Set(),
    currentSession: null,
    nextSignUpNeedsConfirmation: false,
    authListeners: new Set(),
    tables: {
      equipment: [],
      equipment_loans: [],
      user_push_tokens: [],
      user_notifications: [],
      lab_documents: [],
    },
    storageBuckets,
    functionInvocations: [],
    dispatchedPushes: [],
    signOutCalls: [],
    failures: {
      tableErrors: new Map(),
      rpcErrors: new Map(),
      storageErrors: new Map(),
      functionErrors: new Map(),
      authError: {},
    },
  };
}

const backendState: FakeBackendState = createInitialState();

function deriveStorageKey(url: string): string {
  try {
    const projectRef = new URL(url).hostname.split(".")[0];
    return projectRef ? `sb-${projectRef}-auth-token` : "sb-fides-e2e-auth-token";
  } catch {
    return "sb-fides-e2e-auth-token";
  }
}

function getGlobalWebStorage(): SupportedAuthStorage | null {
  const globalRecord = globalThis as { localStorage?: SupportedAuthStorage };
  return globalRecord.localStorage ?? null;
}

function sanitizeStorageKey(key: string): string {
  return key.replace(KEY_SAFE_REGEX, "_");
}

function getChunkCountKey(baseKey: string): string {
  return `${baseKey}.count`;
}

function getChunkKey(baseKey: string, index: number): string {
  return `${baseKey}.chunk.${index}`;
}

function writeNativeSessionChunksSync(storageKey: string, serialized: string): void {
  const secureStore = getSecureStoreMap();
  const baseKey = sanitizeStorageKey(storageKey);
  const countKey = getChunkCountKey(baseKey);
  const previousCountRaw = secureStore.get(countKey);
  const previousCount = previousCountRaw ? Number.parseInt(previousCountRaw, 10) : 0;

  const chunks: string[] = [];
  for (let offset = 0; offset < serialized.length; offset += SECURE_STORE_CHUNK_SIZE) {
    chunks.push(serialized.slice(offset, offset + SECURE_STORE_CHUNK_SIZE));
  }

  chunks.forEach((chunk, index) => {
    secureStore.set(getChunkKey(baseKey, index), chunk);
  });
  secureStore.set(countKey, String(chunks.length));

  const boundedPreviousCount = Number.isFinite(previousCount)
    ? Math.min(previousCount, MAX_SECURE_STORE_CHUNKS)
    : 0;
  for (let index = chunks.length; index < boundedPreviousCount; index += 1) {
    secureStore.delete(getChunkKey(baseKey, index));
  }
}

function clearNativeSessionChunksSync(storageKey: string): void {
  const secureStore = getSecureStoreMap();
  const baseKey = sanitizeStorageKey(storageKey);
  const countKey = getChunkCountKey(baseKey);
  const countRaw = secureStore.get(countKey);
  const count = countRaw ? Number.parseInt(countRaw, 10) : 0;

  secureStore.delete(countKey);
  const boundedCount = Number.isFinite(count)
    ? Math.min(count, MAX_SECURE_STORE_CHUNKS)
    : 0;
  for (let index = 0; index < boundedCount; index += 1) {
    secureStore.delete(getChunkKey(baseKey, index));
  }
}

function persistSessionToStorageSync(session: Session | null): void {
  const storageKey = deriveStorageKey(
    process.env.EXPO_PUBLIC_SUPABASE_URL ?? configuredSupabaseUrl,
  );

  if (Platform.OS === "web") {
    const webStorage = getGlobalWebStorage();
    if (!webStorage) return;
    if (session) {
      webStorage.setItem(storageKey, JSON.stringify(session));
    } else {
      webStorage.removeItem(storageKey);
    }
    return;
  }

  if (session) {
    writeNativeSessionChunksSync(storageKey, JSON.stringify(session));
  } else {
    clearNativeSessionChunksSync(storageKey);
  }
}

function clearAllPersistedAuthStorageSync(): void {
  const primaryKey = deriveStorageKey(
    process.env.EXPO_PUBLIC_SUPABASE_URL ?? configuredSupabaseUrl,
  );
  const configuredKey = deriveStorageKey(configuredSupabaseUrl);

  clearNativeSessionChunksSync(primaryKey);
  if (configuredKey !== primaryKey) {
    clearNativeSessionChunksSync(configuredKey);
  }

  const secureStore = getSecureStoreMap();
  for (const key of [...secureStore.keys()]) {
    if (AUTH_STORAGE_KEY_PATTERN.test(key)) {
      secureStore.delete(key);
    }
  }

  const webStorage = getGlobalWebStorage();
  if (webStorage) {
    webStorage.removeItem(primaryKey);
    if (configuredKey !== primaryKey) {
      webStorage.removeItem(configuredKey);
    }
  }
}

function toSupabaseUser(record: FakeUserRecord): User {
  return {
    id: record.id,
    aud: "authenticated",
    role: "authenticated",
    email: record.email,
    email_confirmed_at: record.emailConfirmed ? record.created_at : undefined,
    phone: "",
    confirmed_at: record.emailConfirmed ? record.created_at : undefined,
    last_sign_in_at: record.updated_at,
    app_metadata: { ...record.app_metadata },
    user_metadata: { ...record.user_metadata },
    identities: [],
    created_at: record.created_at,
    updated_at: record.updated_at,
    is_anonymous: false,
  };
}

function mintSessionForUser(record: FakeUserRecord): Session {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const session: Session = {
    access_token: nextToken("access"),
    refresh_token: nextToken("refresh"),
    expires_in: DEFAULT_TOKEN_EXPIRY_SECONDS,
    expires_at: nowSeconds + DEFAULT_TOKEN_EXPIRY_SECONDS,
    token_type: "bearer",
    user: toSupabaseUser(record),
  };
  backendState.sessionsByAccessToken.set(session.access_token, session);
  backendState.sessionsByRefreshToken.set(session.refresh_token, session);
  return session;
}

function emitAuthEvent(event: AuthChangeEvent, session: Session | null): void {
  for (const listener of [...backendState.authListeners]) {
    listener(event, session);
  }
}

function createPostgrestError(
  message: string,
  code: string,
  details = "",
  hint = "",
): PostgrestError {
  return new PostgrestError({ message, details, hint, code });
}

function createStorageError(message: string, status: number, code: string): StorageApiError {
  return new StorageApiError(message, status, String(status), "storage", code);
}

function cloneRow<T>(row: T): T {
  return JSON.parse(JSON.stringify(row)) as T;
}

function stripParenthesizedEmbeds(columns: string): string {
  let result = "";
  let depth = 0;
  for (const ch of columns) {
    if (ch === "(") {
      if (depth === 0) {
        result += "(";
      }
      depth += 1;
      continue;
    }
    if (ch === ")") {
      depth = Math.max(0, depth - 1);
      if (depth === 0) {
        result += ")";
      }
      continue;
    }
    if (depth === 0) {
      result += ch;
    }
  }
  return result;
}

function projectRow(row: GenericRow, columns: string | undefined): GenericRow {
  if (!columns || columns.trim() === "*" || columns.trim() === "") {
    return cloneRow(row);
  }

  const strippedColumns = stripParenthesizedEmbeds(columns);
  const fields = strippedColumns
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !part.includes("("));

  if (fields.length === 0 || fields.includes("*")) {
    return cloneRow(row);
  }

  const projected: GenericRow = {};
  for (const field of fields) {
    if (field in row) {
      projected[field] = cloneRow(row[field]);
    }
  }
  return projected;
}

function parseIsoTimestampMs(value: unknown): number | null {
  if (typeof value !== "string" || !ISO_TIMESTAMP_PREFIX_REGEX.test(value)) {
    return null;
  }
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function compareValues(left: unknown, right: unknown): number {
  if (left === right) return 0;
  if (left === null || left === undefined) return -1;
  if (right === null || right === undefined) return 1;
  if (typeof left === "number" && typeof right === "number") {
    return left - right;
  }
  const leftMs = parseIsoTimestampMs(left);
  const rightMs = parseIsoTimestampMs(right);
  if (leftMs !== null && rightMs !== null) {
    return leftMs - rightMs;
  }
  const leftStr = String(left);
  const rightStr = String(right);
  if (leftStr < rightStr) return -1;
  if (leftStr > rightStr) return 1;
  return 0;
}

function matchesLike(value: unknown, pattern: string, caseInsensitive: boolean): boolean {
  if (typeof value !== "string") return false;
  const escaped = pattern
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/%/g, ".*")
    .replace(/_/g, ".");
  const regex = new RegExp(`^${escaped}$`, caseInsensitive ? "i" : "");
  return regex.test(value);
}

function getTableRows(tableName: string): GenericRow[] | null {
  if (tableName in backendState.tables) {
    return backendState.tables[tableName as TableName] as unknown as GenericRow[];
  }
  return null;
}

function normalizeConflictKeys(onConflict: string | undefined, row: GenericRow): string[] {
  if (onConflict && onConflict.trim().length > 0) {
    return onConflict.split(",").map((column) => column.trim()).filter(Boolean);
  }
  return "id" in row ? ["id"] : [];
}

function applyDefaultColumns(tableName: string, row: GenericRow): GenericRow {
  const nowIso = new Date().toISOString();
  const nextRow: GenericRow = cloneRow(row);
  if (!nextRow.id) {
    nextRow.id = nextUuid(tableName.slice(0, 8).padEnd(8, "0"));
  }
  if ((tableName === "equipment" || tableName === "lab_documents") && !nextRow.created_at) {
    nextRow.created_at = nowIso;
  }
  if (tableName === "lab_documents" && !nextRow.updated_at) {
    nextRow.updated_at = nowIso;
  }
  if (tableName === "user_push_tokens" && !nextRow.updated_at) {
    nextRow.updated_at = nowIso;
  }
  if (tableName === "user_notifications" && !nextRow.created_at) {
    nextRow.created_at = nowIso;
  }
  return nextRow;
}

class FakeQueryBuilder implements PromiseLike<QueryResult> {
  private readonly tableName: string;
  private operation: "select" | "insert" | "update" | "upsert" | "delete" = "select";
  private selectColumns: string | undefined;
  private headOnly = false;
  private countExact = false;
  private payload: GenericRow | GenericRow[] | null = null;
  private onConflict: string | undefined;
  private readonly filters: RowPredicate[] = [];
  private orderSpec: { column: string; ascending: boolean } | null = null;
  private rangeSpec: { from: number; to: number } | null = null;
  private limitCount: number | null = null;
  private cardinality: "many" | "single" | "maybeSingle" = "many";

  constructor(tableName: string) {
    this.tableName = tableName;
  }

  select(columns?: string, options?: { count?: "exact"; head?: boolean }): this {
    this.selectColumns = columns;
    if (options?.count === "exact") this.countExact = true;
    if (options?.head) this.headOnly = true;
    return this;
  }

  insert(values: GenericRow | GenericRow[]): this {
    this.operation = "insert";
    this.payload = cloneRow(values);
    return this;
  }

  update(values: GenericRow): this {
    this.operation = "update";
    this.payload = cloneRow(values);
    return this;
  }

  upsert(values: GenericRow | GenericRow[], options?: { onConflict?: string }): this {
    this.operation = "upsert";
    this.payload = cloneRow(values);
    this.onConflict = options?.onConflict;
    return this;
  }

  delete(): this {
    this.operation = "delete";
    return this;
  }

  eq(column: string, value: unknown): this {
    this.filters.push((row) => row[column] === value);
    return this;
  }

  neq(column: string, value: unknown): this {
    this.filters.push((row) => row[column] !== value);
    return this;
  }

  in(column: string, values: unknown[]): this {
    const allowed = new Set(values);
    this.filters.push((row) => allowed.has(row[column]));
    return this;
  }

  is(column: string, value: null | boolean): this {
    this.filters.push((row) => row[column] === value);
    return this;
  }

  gte(column: string, value: string | number): this {
    this.filters.push((row) => compareValues(row[column], value) >= 0);
    return this;
  }

  gt(column: string, value: string | number): this {
    this.filters.push((row) => compareValues(row[column], value) > 0);
    return this;
  }

  lte(column: string, value: string | number): this {
    this.filters.push((row) => compareValues(row[column], value) <= 0);
    return this;
  }

  lt(column: string, value: string | number): this {
    this.filters.push((row) => compareValues(row[column], value) < 0);
    return this;
  }

  ilike(column: string, pattern: string): this {
    this.filters.push((row) => matchesLike(row[column], pattern, true));
    return this;
  }

  like(column: string, pattern: string): this {
    this.filters.push((row) => matchesLike(row[column], pattern, false));
    return this;
  }

  order(column: string, options?: { ascending?: boolean }): this {
    this.orderSpec = { column, ascending: options?.ascending ?? true };
    return this;
  }

  limit(count: number): this {
    this.limitCount = count;
    return this;
  }

  range(from: number, to: number): this {
    this.rangeSpec = { from, to };
    return this;
  }

  single(): this {
    this.cardinality = "single";
    return this;
  }

  maybeSingle(): this {
    this.cardinality = "maybeSingle";
    return this;
  }

  private execute(): QueryResult {
    const injectedError = backendState.failures.tableErrors.get(this.tableName);
    if (injectedError) {
      return {
        data: null,
        error: injectedError,
        count: null,
        status: 500,
        statusText: "Internal Server Error",
      };
    }

    const tableRows = getTableRows(this.tableName);
    if (!tableRows) {
      return {
        data: null,
        error: createPostgrestError(`Table "${this.tableName}" does not exist.`, "42P01"),
        count: null,
        status: 404,
        statusText: "Not Found",
      };
    }

    let affectedRows = this.runMutationOrSelect(tableRows);

    if (this.orderSpec) {
      const { column, ascending } = this.orderSpec;
      affectedRows = [...affectedRows].sort((left, right) => {
        const cmp = compareValues(left[column], right[column]);
        return ascending ? cmp : -cmp;
      });
    }

    const totalCount = affectedRows.length;

    if (this.rangeSpec) {
      affectedRows = affectedRows.slice(this.rangeSpec.from, this.rangeSpec.to + 1);
    }
    if (this.limitCount !== null) {
      affectedRows = affectedRows.slice(0, this.limitCount);
    }

    const projected = affectedRows.map((row) => projectRow(row, this.selectColumns));

    if (this.cardinality === "single") {
      if (projected.length !== 1) {
        return {
          data: null,
          error: createPostgrestError(
            "JSON object requested, multiple (or no) rows returned",
            "PGRST116",
          ),
          count: this.countExact ? totalCount : null,
          status: 406,
          statusText: "Not Acceptable",
        };
      }
      return {
        data: this.headOnly ? null : projected[0],
        error: null,
        count: this.countExact ? totalCount : null,
        status: 200,
        statusText: "OK",
      };
    }

    if (this.cardinality === "maybeSingle") {
      if (projected.length > 1) {
        return {
          data: null,
          error: createPostgrestError(
            "JSON object requested, multiple (or no) rows returned",
            "PGRST116",
          ),
          count: this.countExact ? totalCount : null,
          status: 406,
          statusText: "Not Acceptable",
        };
      }
      return {
        data: this.headOnly ? null : (projected[0] ?? null),
        error: null,
        count: this.countExact ? totalCount : null,
        status: 200,
        statusText: "OK",
      };
    }

    return {
      data: this.headOnly ? null : projected,
      error: null,
      count: this.countExact ? totalCount : null,
      status: 200,
      statusText: "OK",
    };
  }

  private runMutationOrSelect(tableRows: GenericRow[]): GenericRow[] {
    const matchesFilters = (row: GenericRow) =>
      this.filters.every((predicate) => predicate(row));

    if (this.operation === "select") {
      return tableRows.filter(matchesFilters);
    }

    if (this.operation === "insert") {
      const items = Array.isArray(this.payload)
        ? this.payload
        : this.payload
          ? [this.payload]
          : [];
      const inserted = items.map((item) => applyDefaultColumns(this.tableName, item));
      tableRows.push(...inserted);
      return inserted;
    }

    if (this.operation === "upsert") {
      const items = Array.isArray(this.payload)
        ? this.payload
        : this.payload
          ? [this.payload]
          : [];
      const affected: GenericRow[] = [];

      for (const item of items) {
        const conflictKeys = normalizeConflictKeys(this.onConflict, item);
        const existingIndex = conflictKeys.length > 0
          ? tableRows.findIndex((row) =>
              conflictKeys.every((key) => row[key] === item[key]),
            )
          : -1;

        if (existingIndex >= 0) {
          const merged = applyDefaultColumns(this.tableName, {
            ...tableRows[existingIndex],
            ...item,
          });
          if (this.tableName === "user_push_tokens" || this.tableName === "lab_documents") {
            merged.updated_at = new Date().toISOString();
          }
          tableRows[existingIndex] = merged;
          affected.push(merged);
        } else {
          const inserted = applyDefaultColumns(this.tableName, item);
          tableRows.push(inserted);
          affected.push(inserted);
        }
      }
      return affected;
    }

    if (this.operation === "update") {
      const updates = Array.isArray(this.payload) ? {} : cloneRow(this.payload ?? {});
      const updatedRows: GenericRow[] = [];
      for (let index = 0; index < tableRows.length; index += 1) {
        if (!matchesFilters(tableRows[index])) continue;
        const nextRow = cloneRow({ ...tableRows[index], ...updates });
        tableRows[index] = nextRow;
        updatedRows.push(nextRow);
      }
      return updatedRows;
    }

    const deletedRows: GenericRow[] = [];
    for (let index = tableRows.length - 1; index >= 0; index -= 1) {
      if (!matchesFilters(tableRows[index])) continue;
      const [removed] = tableRows.splice(index, 1);
      deletedRows.unshift(removed);
    }
    return deletedRows;
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
  }
}

function insertFrontOfficeNotifications(
  loan: EquipmentLoanRow,
  equipment: EquipmentRow,
  eventType: "loan_requested" | "return_requested",
  title: string,
  body: string,
): void {
  const nowIso = new Date().toISOString();
  const frontOfficeUsers = backendState.users.filter(
    (user) => user.app_metadata.role === "admin",
  );
  for (const staff of frontOfficeUsers) {
    backendState.tables.user_notifications.push({
      id: nextUuid("notif"),
      recipient_id: staff.id,
      loan_id: loan.id,
      event_type: eventType,
      title,
      body,
      data: { screen: "/staff-requests", loanId: loan.id, equipmentId: equipment.id },
      created_at: nowIso,
      read_at: null,
      push_sent_at: null,
    });
  }
}

function insertBorrowerNotification(
  loan: EquipmentLoanRow,
  eventType: "loan_approved" | "loan_rejected" | "return_accepted" | "return_rejected",
  title: string,
  body: string,
): void {
  backendState.tables.user_notifications.push({
    id: nextUuid("notif"),
    recipient_id: loan.borrower_id,
    loan_id: loan.id,
    event_type: eventType,
    title,
    body,
    data: { screen: "/loans", loanId: loan.id, equipmentId: loan.equipment_id },
    created_at: new Date().toISOString(),
    read_at: null,
    push_sent_at: null,
  });
}

function executeRpc(fnName: string, args: Record<string, unknown> = {}): QueryResult {
  const injectedError = backendState.failures.rpcErrors.get(fnName);
  if (injectedError) {
    return {
      data: null,
      error: injectedError,
      count: null,
      status: 400,
      statusText: "Bad Request",
    };
  }

  const session = backendState.currentSession;
  const userId = session?.user.id ?? null;
  const isAdminRole = session?.user.app_metadata?.role === "admin";
  const nowIso = new Date().toISOString();

  if (fnName === "request_equipment_loan") {
    if (!userId || !session) {
      return {
        data: null,
        error: createPostgrestError("Authentication required.", "42501"),
        count: null,
        status: 401,
        statusText: "Unauthorized",
      };
    }

    const assetCode = typeof args.p_asset_code === "string" ? args.p_asset_code.trim() : "";
    if (!assetCode) {
      return {
        data: null,
        error: createPostgrestError("Equipment code is required.", "22023"),
        count: null,
        status: 400,
        statusText: "Bad Request",
      };
    }

    const equipment = backendState.tables.equipment.find(
      (item) => item.asset_code === assetCode,
    );
    if (!equipment) {
      return {
        data: null,
        error: createPostgrestError("Equipment code was not found.", "P0002"),
        count: null,
        status: 404,
        statusText: "Not Found",
      };
    }
    if (equipment.status !== "available") {
      return {
        data: null,
        error: createPostgrestError("Equipment is not available.", "P0001"),
        count: null,
        status: 400,
        statusText: "Bad Request",
      };
    }

    const duplicate = backendState.tables.equipment_loans.some(
      (loan) =>
        loan.equipment_id === equipment.id &&
        loan.borrower_id === userId &&
        ["pending", "approved", "return_pending", "return_rejected"].includes(loan.status),
    );
    if (duplicate) {
      return {
        data: null,
        error: createPostgrestError(
          "You already have an active request for this equipment.",
          "23505",
        ),
        count: null,
        status: 409,
        statusText: "Conflict",
      };
    }

    const loan: EquipmentLoanRow = {
      id: nextUuid("loan"),
      equipment_id: equipment.id,
      borrower_id: userId,
      borrower_email: session.user.email ?? null,
      status: "pending",
      purpose: null,
      notes: null,
      planned_return_at: null,
      requested_at: nowIso,
      decided_at: null,
      decided_by: null,
      due_at: null,
      return_requested_at: null,
      return_rejected_at: null,
      returned_at: null,
      returned_by: null,
    };
    backendState.tables.equipment_loans.push(loan);
    insertFrontOfficeNotifications(
      loan,
      equipment,
      "loan_requested",
      "Permintaan peminjaman baru",
      `${equipment.name} (${equipment.asset_code}) diajukan oleh ${session.user.email ?? "peminjam"}.`,
    );

    return {
      data: cloneRow(loan),
      error: null,
      count: null,
      status: 200,
      statusText: "OK",
    };
  }

  if (fnName === "decide_equipment_loan") {
    if (!userId || !isAdminRole) {
      return {
        data: null,
        error: createPostgrestError("Admin access required.", "42501"),
        count: null,
        status: 403,
        statusText: "Forbidden",
      };
    }
    if (typeof args.p_approve !== "boolean") {
      return {
        data: null,
        error: createPostgrestError("Approval decision is required.", "22023"),
        count: null,
        status: 400,
        statusText: "Bad Request",
      };
    }

    const loan = backendState.tables.equipment_loans.find(
      (item) => item.id === args.p_loan_id && item.status === "pending",
    );
    if (!loan) {
      return {
        data: null,
        error: createPostgrestError("Pending loan request was not found.", "P0002"),
        count: null,
        status: 404,
        statusText: "Not Found",
      };
    }
    if (loan.borrower_id === userId) {
      return {
        data: null,
        error: createPostgrestError("You cannot decide your own loan request.", "42501"),
        count: null,
        status: 403,
        statusText: "Forbidden",
      };
    }

    const equipment = backendState.tables.equipment.find(
      (item) => item.id === loan.equipment_id,
    );
    if (args.p_approve) {
      if (!equipment || equipment.status !== "available") {
        return {
          data: null,
          error: createPostgrestError("Equipment is no longer available.", "P0001"),
          count: null,
          status: 400,
          statusText: "Bad Request",
        };
      }
      equipment.status = "on_loan";
      loan.status = "approved";
      loan.decided_at = nowIso;
      loan.decided_by = userId;
      loan.due_at = new Date(Date.now() + SEVEN_DAYS_MS).toISOString();
      insertBorrowerNotification(
        loan,
        "loan_approved",
        "Peminjaman disetujui",
        `${equipment.name} disetujui untuk dipinjam.`,
      );
    } else {
      loan.status = "rejected";
      loan.decided_at = nowIso;
      loan.decided_by = userId;
      insertBorrowerNotification(
        loan,
        "loan_rejected",
        "Peminjaman ditolak",
        `Permintaan peminjaman ${equipment?.name ?? "alat"} ditolak.`,
      );
    }

    return {
      data: cloneRow(loan),
      error: null,
      count: null,
      status: 200,
      statusText: "OK",
    };
  }

  if (fnName === "request_equipment_return") {
    if (!userId) {
      return {
        data: null,
        error: createPostgrestError("Authentication required.", "42501"),
        count: null,
        status: 401,
        statusText: "Unauthorized",
      };
    }

    const loan = backendState.tables.equipment_loans.find(
      (item) =>
        item.id === args.p_loan_id &&
        item.borrower_id === userId &&
        (item.status === "approved" || item.status === "return_rejected"),
    );
    if (!loan) {
      return {
        data: null,
        error: createPostgrestError("Active loan was not found.", "P0002"),
        count: null,
        status: 404,
        statusText: "Not Found",
      };
    }

    loan.status = "return_pending";
    loan.return_requested_at = nowIso;

    const equipment = backendState.tables.equipment.find(
      (item) => item.id === loan.equipment_id,
    );
    if (equipment) {
      insertFrontOfficeNotifications(
        loan,
        equipment,
        "return_requested",
        "Permintaan pengembalian alat",
        `${equipment.name} (${equipment.asset_code}) siap diperiksa untuk pengembalian.`,
      );
    }

    return {
      data: cloneRow(loan),
      error: null,
      count: null,
      status: 200,
      statusText: "OK",
    };
  }

  if (fnName === "decide_equipment_return") {
    if (!userId || !isAdminRole) {
      return {
        data: null,
        error: createPostgrestError("Admin access required.", "42501"),
        count: null,
        status: 403,
        statusText: "Forbidden",
      };
    }
    if (typeof args.p_accept !== "boolean") {
      return {
        data: null,
        error: createPostgrestError("Return decision is required.", "22023"),
        count: null,
        status: 400,
        statusText: "Bad Request",
      };
    }

    const loan = backendState.tables.equipment_loans.find(
      (item) => item.id === args.p_loan_id && item.status === "return_pending",
    );
    if (!loan) {
      return {
        data: null,
        error: createPostgrestError("Pending return was not found.", "P0002"),
        count: null,
        status: 404,
        statusText: "Not Found",
      };
    }
    if (loan.borrower_id === userId) {
      return {
        data: null,
        error: createPostgrestError("You cannot decide your own return.", "42501"),
        count: null,
        status: 403,
        statusText: "Forbidden",
      };
    }

    const equipment = backendState.tables.equipment.find(
      (item) => item.id === loan.equipment_id,
    );
    if (args.p_accept) {
      if (!equipment || equipment.status !== "on_loan") {
        return {
          data: null,
          error: createPostgrestError("Equipment loan state is inconsistent.", "P0001"),
          count: null,
          status: 400,
          statusText: "Bad Request",
        };
      }
      equipment.status = "available";
      loan.status = "returned";
      loan.returned_at = nowIso;
      loan.returned_by = userId;
      insertBorrowerNotification(
        loan,
        "return_accepted",
        "Pengembalian dikonfirmasi",
        `${equipment.name} telah diterima kembali oleh Admin.`,
      );
    } else {
      loan.status = "return_rejected";
      loan.return_rejected_at = nowIso;
      insertBorrowerNotification(
        loan,
        "return_rejected",
        "Pengembalian perlu dicek ulang",
        `Pengembalian ${equipment?.name ?? "alat"} ditolak. Ajukan kembali setelah pemeriksaan.`,
      );
    }

    return {
      data: cloneRow(loan),
      error: null,
      count: null,
      status: 200,
      statusText: "OK",
    };
  }

  return {
    data: null,
    error: createPostgrestError(`Function "${fnName}" not found.`, "42883"),
    count: null,
    status: 404,
    statusText: "Not Found",
  };
}

function getStorageError(bucket: string, path: string): StorageApiError | null {
  return (
    backendState.failures.storageErrors.get(`${bucket}:${path}`) ??
    backendState.failures.storageErrors.get(`${bucket}:*`) ??
    null
  );
}

function normalizeUploadBytes(fileBody: unknown): Uint8Array {
  if (fileBody instanceof Uint8Array) return fileBody;
  if (fileBody instanceof ArrayBuffer) return new Uint8Array(fileBody);
  if (typeof fileBody === "string") return new TextEncoder().encode(fileBody);
  return new Uint8Array([102, 105, 100, 101, 115]);
}

function createStorageBucketApi(bucket: string) {
  return {
    async upload(
      path: string,
      fileBody: unknown,
      options?: { contentType?: string; upsert?: boolean },
    ) {
      const injectedError = getStorageError(bucket, path);
      if (injectedError) {
        return { data: null, error: injectedError };
      }

      let bucketMap = backendState.storageBuckets.get(bucket);
      if (!bucketMap) {
        bucketMap = new Map();
        backendState.storageBuckets.set(bucket, bucketMap);
      }

      if (!options?.upsert && bucketMap.has(path)) {
        return {
          data: null,
          error: createStorageError("The resource already exists", 409, "Duplicate"),
        };
      }

      bucketMap.set(path, {
        path,
        content: normalizeUploadBytes(fileBody),
        contentType: options?.contentType ?? "application/octet-stream",
        updatedAt: new Date().toISOString(),
      });

      return { data: { id: path, path, fullPath: `${bucket}/${path}` }, error: null };
    },

    getPublicUrl(path: string) {
      const baseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? configuredSupabaseUrl;
      return {
        data: {
          publicUrl: `${baseUrl}/storage/v1/object/public/${bucket}/${path}`,
        },
      };
    },

    async createSignedUrl(path: string, expiresIn: number) {
      const injectedError = getStorageError(bucket, path);
      if (injectedError) {
        return { data: null, error: injectedError };
      }

      const bucketMap = backendState.storageBuckets.get(bucket);
      if (!bucketMap?.has(path)) {
        return {
          data: null,
          error: createStorageError("Object not found", 404, "NoSuchKey"),
        };
      }

      const baseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? configuredSupabaseUrl;
      return {
        data: {
          signedUrl: `${baseUrl}/storage/v1/object/sign/${bucket}/${path}?token=fake-${expiresIn}`,
        },
        error: null,
      };
    },

    async download(path: string) {
      const injectedError = getStorageError(bucket, path);
      if (injectedError) {
        return { data: null, error: injectedError };
      }

      const stored = backendState.storageBuckets.get(bucket)?.get(path);
      if (!stored) {
        return {
          data: null,
          error: createStorageError("Object not found", 404, "NoSuchKey"),
        };
      }

      return {
        data: new Blob([stored.content.slice().buffer], { type: stored.contentType }),
        error: null,
      };
    },

    async remove(paths: string[]) {
      const bucketMap = backendState.storageBuckets.get(bucket);
      const removed: { name: string }[] = [];
      if (bucketMap) {
        for (const path of paths) {
          if (bucketMap.delete(path)) {
            removed.push({ name: path });
          }
        }
      }
      return { data: removed, error: null };
    },

    async list(prefix = "") {
      const bucketMap = backendState.storageBuckets.get(bucket);
      if (!bucketMap) {
        return { data: [], error: null };
      }
      const items = [...bucketMap.values()]
        .filter((item) => item.path.startsWith(prefix))
        .map((item) => ({
          name: item.path,
          id: item.path,
          updated_at: item.updatedAt,
          created_at: item.updatedAt,
          last_accessed_at: item.updatedAt,
          metadata: { size: item.content.byteLength, mimetype: item.contentType },
        }));
      return { data: items, error: null };
    },
  };
}

const fakeAuth = {
  async getSession() {
    return {
      data: {
        session: backendState.currentSession ? cloneRow(backendState.currentSession) : null,
      },
      error: null,
    };
  },

  onAuthStateChange(callback: (event: AuthChangeEvent, session: Session | null) => void) {
    backendState.authListeners.add(callback);
    return {
      data: {
        subscription: {
          id: nextUuid("sub"),
          callback,
          unsubscribe: () => {
            backendState.authListeners.delete(callback);
          },
        },
      },
    };
  },

  async signUp(credentials: {
    email: string;
    password: string;
    options?: { data?: Record<string, unknown> };
  }) {
    const injectedError = backendState.failures.authError.signUp;
    if (injectedError) {
      return { data: { user: null, session: null }, error: injectedError };
    }

    const emailNormalized = credentials.email.trim().toLowerCase();
    const existing = backendState.users.find(
      (user) => user.email.toLowerCase() === emailNormalized,
    );
    if (existing) {
      return {
        data: { user: null, session: null },
        error: new AuthError("User already registered", 422, "user_already_exists"),
      };
    }

    const nowIso = new Date().toISOString();
    const needsConfirmation = backendState.nextSignUpNeedsConfirmation;
    const record: FakeUserRecord = {
      id: nextUuid("user"),
      email: credentials.email.trim(),
      password: credentials.password,
      emailConfirmed: !needsConfirmation,
      app_metadata: {},
      user_metadata: { ...(credentials.options?.data ?? {}) },
      created_at: nowIso,
      updated_at: nowIso,
    };
    backendState.users.push(record);

    if (needsConfirmation) {
      return {
        data: { user: toSupabaseUser(record), session: null },
        error: null,
      };
    }

    const session = mintSessionForUser(record);
    backendState.currentSession = session;
    persistSessionToStorageSync(session);
    emitAuthEvent("SIGNED_IN", cloneRow(session));

    return {
      data: { user: cloneRow(session.user), session: cloneRow(session) },
      error: null,
    };
  },

  async signInWithPassword(credentials: { email: string; password: string }) {
    const injectedError = backendState.failures.authError.signIn;
    if (injectedError) {
      return { data: { user: null, session: null }, error: injectedError };
    }

    const emailNormalized = credentials.email.trim().toLowerCase();
    const record = backendState.users.find(
      (user) => user.email.toLowerCase() === emailNormalized,
    );

    if (!record || record.password !== credentials.password) {
      return {
        data: { user: null, session: null },
        error: new AuthError("Invalid login credentials", 400, "invalid_credentials"),
      };
    }

    if (!record.emailConfirmed) {
      return {
        data: { user: null, session: null },
        error: new AuthError("Email not confirmed", 400, "email_not_confirmed"),
      };
    }

    const session = mintSessionForUser(record);
    backendState.currentSession = session;
    persistSessionToStorageSync(session);
    emitAuthEvent("SIGNED_IN", cloneRow(session));

    return {
      data: { user: cloneRow(session.user), session: cloneRow(session) },
      error: null,
    };
  },

  async setSession(tokens: { access_token: string; refresh_token: string }) {
    const injectedError = backendState.failures.authError.setSession;
    if (injectedError) {
      return { data: { user: null, session: null }, error: injectedError };
    }

    if (
      !tokens.refresh_token ||
      backendState.expiredRefreshTokens.has(tokens.refresh_token) ||
      backendState.invalidatedAccessTokens.has(tokens.access_token)
    ) {
      return {
        data: { user: null, session: null },
        error: new AuthError("Invalid Refresh Token", 400, "refresh_token_not_found"),
      };
    }

    const storedSession = backendState.sessionsByRefreshToken.get(tokens.refresh_token);

    if (!storedSession) {
      return {
        data: { user: null, session: null },
        error: new AuthError("Invalid Refresh Token", 400, "refresh_token_not_found"),
      };
    }

    const userRecord = backendState.users.find((item) => item.id === storedSession.user.id);
    if (!userRecord) {
      return {
        data: { user: null, session: null },
        error: new AuthError("User not found", 404, "user_not_found"),
      };
    }

    const nextSession = mintSessionForUser(userRecord);
    backendState.currentSession = nextSession;
    persistSessionToStorageSync(nextSession);
    emitAuthEvent("SIGNED_IN", cloneRow(nextSession));

    return {
      data: { user: cloneRow(nextSession.user), session: cloneRow(nextSession) },
      error: null,
    };
  },

  async signOut(options?: { scope?: "global" | "local" | "others" }) {
    backendState.signOutCalls.push({
      scope: options?.scope,
      calledAt: new Date().toISOString(),
    });

    const injectedError = backendState.failures.authError.signOut;
    if (injectedError) {
      return { error: injectedError };
    }

    backendState.currentSession = null;
    persistSessionToStorageSync(null);
    emitAuthEvent("SIGNED_OUT", null);
    return { error: null };
  },

  async updateUser(attributes: { data?: Record<string, unknown>; email?: string }) {
    const injectedError = backendState.failures.authError.updateUser;
    if (injectedError) {
      return { data: { user: null }, error: injectedError };
    }

    const currentSession = backendState.currentSession;
    if (!currentSession) {
      return {
        data: { user: null },
        error: new AuthError("Auth session missing!", 401, "session_not_found"),
      };
    }

    const record = backendState.users.find((user) => user.id === currentSession.user.id);
    if (!record) {
      return {
        data: { user: null },
        error: new AuthError("User not found", 404, "user_not_found"),
      };
    }

    if (attributes.email) {
      record.email = attributes.email;
    }
    if (attributes.data) {
      record.user_metadata = { ...record.user_metadata, ...attributes.data };
    }
    record.updated_at = new Date().toISOString();

    const updatedUser = toSupabaseUser(record);
    const updatedSession: Session = {
      ...currentSession,
      user: updatedUser,
    };
    backendState.currentSession = updatedSession;
    backendState.sessionsByAccessToken.set(updatedSession.access_token, updatedSession);
    backendState.sessionsByRefreshToken.set(updatedSession.refresh_token, updatedSession);
    persistSessionToStorageSync(updatedSession);
    emitAuthEvent("USER_UPDATED", cloneRow(updatedSession));

    return {
      data: { user: cloneRow(updatedUser) },
      error: null,
    };
  },
};

const fakeFunctions = {
  async invoke(functionName: string, options?: { body?: unknown }) {
    const injectedError = backendState.failures.functionErrors.get(functionName);
    if (injectedError) {
      return { data: null, error: injectedError };
    }

    backendState.functionInvocations.push({
      name: functionName,
      body: options?.body ?? null,
      calledAt: new Date().toISOString(),
    });

    if (functionName !== "dispatch-loan-push") {
      return {
        data: null,
        error: new FunctionsHttpError({ status: 404, statusText: "Not Found" }),
      };
    }

    const bodyRecord =
      options?.body && typeof options.body === "object"
        ? (options.body as Record<string, unknown>)
        : null;
    const requestedLoanId = typeof bodyRecord?.loanId === "string"
      ? bodyRecord.loanId
      : typeof bodyRecord?.loan_id === "string"
        ? bodyRecord.loan_id
        : null;

    const pendingNotifications = backendState.tables.user_notifications.filter(
      (notification) =>
        notification.push_sent_at === null &&
        (!requestedLoanId || notification.loan_id === requestedLoanId),
    );

    const nowIso = new Date().toISOString();
    let sentCount = 0;

    for (const notification of pendingNotifications) {
      const tokens = backendState.tables.user_push_tokens.filter(
        (token) => token.user_id === notification.recipient_id,
      );
      for (const tokenRow of tokens) {
        backendState.dispatchedPushes.push({
          to: tokenRow.expo_push_token,
          title: notification.title,
          body: notification.body,
          data: notification.data ?? undefined,
          recipientId: notification.recipient_id,
          notificationId: notification.id,
        });
        sentCount += 1;
      }
      notification.push_sent_at = nowIso;
    }

    return {
      data: { sent: sentCount },
      error: null,
    };
  },
};

const fakeClientDelegate = {
  auth: fakeAuth,
  from(table: string) {
    return new FakeQueryBuilder(table);
  },
  rpc(fnName: string, args?: Record<string, unknown>) {
    return Promise.resolve(executeRpc(fnName, args));
  },
  storage: {
    from(bucket: string) {
      return createStorageBucketApi(bucket);
    },
  },
  functions: fakeFunctions,
};

/** Resets all in-memory users, sessions, tables, storage objects, pushes, and injected errors. */
export function resetFakeBackend(): void {
  idCounter = 1;
  tokenCounter = 1;
  backendState.users = [];
  backendState.sessionsByAccessToken.clear();
  backendState.sessionsByRefreshToken.clear();
  backendState.expiredRefreshTokens.clear();
  backendState.invalidatedAccessTokens.clear();
  backendState.currentSession = null;
  backendState.nextSignUpNeedsConfirmation = false;
  backendState.authListeners.clear();
  backendState.tables.equipment = [];
  backendState.tables.equipment_loans = [];
  backendState.tables.user_push_tokens = [];
  backendState.tables.user_notifications = [];
  backendState.tables.lab_documents = [];
  backendState.storageBuckets.clear();
  backendState.storageBuckets.set("avatars", new Map());
  backendState.storageBuckets.set("lab-documents", new Map());
  backendState.functionInvocations = [];
  backendState.dispatchedPushes = [];
  backendState.signOutCalls = [];
  clearBackendFailures();
  clearAllPersistedAuthStorageSync();
}

/** Seeds fake auth users and optionally activates a session for the user marked `active`. */
export function seedUsers(users: SeedUserInput[]): FakeUserRecord[] {
  const nowIso = new Date().toISOString();
  const created: FakeUserRecord[] = [];

  for (const input of users) {
    const appMetadata: Record<string, unknown> = cloneRow(input.app_metadata ?? {});
    if (input.role === "admin") {
      appMetadata.role = "admin";
    }

    const userMetadata: Record<string, unknown> = cloneRow(input.user_metadata ?? {});
    if (input.fullName !== undefined) userMetadata.full_name = input.fullName;
    if (input.avatarUrl !== undefined) userMetadata.avatar_url = input.avatarUrl;
    if (input.avatarUpdatedAt !== undefined) {
      userMetadata.avatar_updated_at = input.avatarUpdatedAt;
    }

    const record: FakeUserRecord = {
      id: input.id ?? nextUuid("user"),
      email: input.email,
      password: input.password,
      emailConfirmed: input.emailConfirmed ?? true,
      app_metadata: appMetadata,
      user_metadata: userMetadata,
      created_at: nowIso,
      updated_at: nowIso,
    };

    backendState.users.push(record);
    created.push(record);

    const session = mintSessionForUser(record);
    if (input.active) {
      backendState.currentSession = session;
      persistSessionToStorageSync(session);
    }
  }

  return created;
}

/** Seeds rows into `public.equipment`. */
export function seedEquipment(items: Partial<EquipmentRow>[]): EquipmentRow[] {
  const nowIso = new Date().toISOString();
  const seeded = items.map((item, index): EquipmentRow => {
    const row: EquipmentRow = {
      id: item.id ?? nextUuid("equip"),
      asset_code: item.asset_code ?? `EQ-${index + 1}`,
      name: item.name ?? `Alat Lab ${index + 1}`,
      category: item.category ?? "Instrumen",
      description: item.description ?? null,
      image_url: item.image_url ?? null,
      status: item.status ?? "available",
      created_at: item.created_at ?? nowIso,
    };
    return row;
  });
  backendState.tables.equipment.push(...seeded);
  return seeded;
}

/** Seeds rows into `public.equipment_loans`. */
export function seedLoans(items: Partial<EquipmentLoanRow>[]): EquipmentLoanRow[] {
  const nowIso = new Date().toISOString();
  const seeded = items.map((item): EquipmentLoanRow => ({
    id: item.id ?? nextUuid("loan"),
    equipment_id: item.equipment_id ?? nextUuid("equip"),
    borrower_id: item.borrower_id ?? nextUuid("user"),
    borrower_email: item.borrower_email ?? null,
    status: item.status ?? "pending",
    purpose: item.purpose ?? null,
    notes: item.notes ?? null,
    planned_return_at: item.planned_return_at ?? null,
    requested_at: item.requested_at ?? nowIso,
    decided_at: item.decided_at ?? null,
    decided_by: item.decided_by ?? null,
    due_at: item.due_at ?? null,
    return_requested_at: item.return_requested_at ?? null,
    return_rejected_at: item.return_rejected_at ?? null,
    returned_at: item.returned_at ?? null,
    returned_by: item.returned_by ?? null,
  }));
  backendState.tables.equipment_loans.push(...seeded);
  return seeded;
}

/** Seeds rows into `public.user_notifications`. */
export function seedNotifications(
  items: Partial<FakeUserNotificationRow>[],
): FakeUserNotificationRow[] {
  const nowIso = new Date().toISOString();
  const seeded = items.map((item): FakeUserNotificationRow => ({
    id: item.id ?? nextUuid("notif"),
    recipient_id: item.recipient_id ?? nextUuid("user"),
    loan_id: item.loan_id ?? null,
    event_type: item.event_type ?? "loan_approved",
    title: item.title ?? "Notifikasi Fides",
    body: item.body ?? "Pembaruan status peminjaman alat.",
    data: cloneRow(item.data ?? { screen: "/loans" }),
    created_at: item.created_at ?? nowIso,
    read_at: item.read_at ?? null,
    push_sent_at: item.push_sent_at ?? null,
  }));
  backendState.tables.user_notifications.push(...seeded);
  return seeded;
}

/** Seeds rows into `public.lab_documents`. */
export function seedDocuments(items: Partial<FakeLabDocumentRow>[]): FakeLabDocumentRow[] {
  const nowIso = new Date().toISOString();
  const seeded = items.map((item, index): FakeLabDocumentRow => ({
    id: item.id ?? nextUuid("doc"),
    title: item.title ?? `Dokumen Lab ${index + 1}`,
    category: item.category ?? "sop",
    description: item.description ?? null,
    storage_path: item.storage_path ?? null,
    external_url: item.external_url ?? null,
    file_name: item.file_name ?? null,
    mime_type: item.mime_type ?? "application/pdf",
    file_size_bytes: item.file_size_bytes ?? 1024,
    is_published: item.is_published ?? true,
    created_at: item.created_at ?? nowIso,
    updated_at: item.updated_at ?? nowIso,
  }));
  backendState.tables.lab_documents.push(...seeded);
  return seeded;
}

/** Seeds an object into a fake Supabase storage bucket (`avatars`, `lab-documents`, etc.). */
export function seedStorageObject(
  bucket: string,
  path: string,
  content: Uint8Array | string = "fake-document-bytes",
  contentType = "application/pdf",
): void {
  let bucketMap = backendState.storageBuckets.get(bucket);
  if (!bucketMap) {
    bucketMap = new Map();
    backendState.storageBuckets.set(bucket, bucketMap);
  }
  bucketMap.set(path, {
    path,
    content: normalizeUploadBytes(content),
    contentType,
    updatedAt: new Date().toISOString(),
  });
}

/** Activates a fresh session for an existing seeded user and syncs persisted auth storage. */
export async function setActiveFakeSession(userId: string | null): Promise<Session | null> {
  if (!userId) {
    backendState.currentSession = null;
    persistSessionToStorageSync(null);
    emitAuthEvent("SIGNED_OUT", null);
    return null;
  }

  const record = backendState.users.find((user) => user.id === userId);
  if (!record) {
    throw new Error(`Fake user "${userId}" not found.`);
  }

  const session = mintSessionForUser(record);
  backendState.currentSession = session;
  persistSessionToStorageSync(session);
  emitAuthEvent("SIGNED_IN", cloneRow(session));
  return cloneRow(session);
}

/** Controls whether the next `signUp` call returns `session: null` (email confirmation required). */
export function setNextSignUpNeedsConfirmation(needsConfirmation: boolean): void {
  backendState.nextSignUpNeedsConfirmation = needsConfirmation;
}

/** Marks a refresh token as expired so `setSession` fails with `Invalid Refresh Token`. */
export function expireRefreshToken(refreshToken: string): void {
  backendState.expiredRefreshTokens.add(refreshToken);
}

/** Marks an access token as invalid so `setSession` rejects it. */
export function invalidateAccessToken(accessToken: string): void {
  backendState.invalidatedAccessTokens.add(accessToken);
}

/** Injects deterministic errors into table, RPC, storage, function, or auth operations. */
export function injectBackendFailure(
  target:
    | { kind: "table"; table: string; message: string; code?: string }
    | { kind: "rpc"; fn: string; message: string; code?: string }
    | { kind: "storage"; bucket: string; path?: string; message: string; status?: number; code?: string }
    | { kind: "function"; name: string; status?: number; statusText?: string }
    | { kind: "auth"; operation: AuthOperationName; message: string; status?: number; code?: string },
): void {
  if (target.kind === "table") {
    backendState.failures.tableErrors.set(
      target.table,
      createPostgrestError(target.message, target.code ?? "50000"),
    );
    return;
  }
  if (target.kind === "rpc") {
    backendState.failures.rpcErrors.set(
      target.fn,
      createPostgrestError(target.message, target.code ?? "P0001"),
    );
    return;
  }
  if (target.kind === "storage") {
    const key = `${target.bucket}:${target.path ?? "*"}`;
    const status = target.status ?? 404;
    backendState.failures.storageErrors.set(
      key,
      createStorageError(target.message, status, target.code ?? "StorageError"),
    );
    return;
  }
  if (target.kind === "function") {
    backendState.failures.functionErrors.set(
      target.name,
      new FunctionsHttpError({
        status: target.status ?? 500,
        statusText: target.statusText ?? "Internal Server Error",
      }),
    );
    return;
  }
  backendState.failures.authError[target.operation] = new AuthError(
    target.message,
    target.status ?? 400,
    target.code,
  );
}

/** Clears all injected backend failure hooks. */
export function clearBackendFailures(): void {
  backendState.failures.tableErrors.clear();
  backendState.failures.rpcErrors.clear();
  backendState.failures.storageErrors.clear();
  backendState.failures.functionErrors.clear();
  backendState.failures.authError = {};
}

/** Returns a read-only snapshot of the current in-memory backend state for test assertions. */
export function getFakeBackendState(): Readonly<FakeBackendState> {
  return backendState;
}

/** Returns the singleton fake Supabase client cast to `SupabaseClient<Database>`. */
export function getFakeSupabaseClient(): SupabaseClient<Database> {
  return fakeClientDelegate as unknown as SupabaseClient<Database>;
}

/** Jest mock factory replacing `@supabase/supabase-js`'s `createClient`. */
export function mockCreateSupabaseClient(
  supabaseUrl: string,
  _supabaseKey: string,
  _options?: ClientCreateOptions,
): SupabaseClient<Database> {
  configuredSupabaseUrl = supabaseUrl || DEFAULT_SUPABASE_URL;
  if (backendState.currentSession) {
    persistSessionToStorageSync(backendState.currentSession);
  }
  return getFakeSupabaseClient();
}
