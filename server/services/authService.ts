import crypto from 'node:crypto';
import { isUniqueConstraintError } from '../db/connection.ts';
import type { AppDatabase } from '../db/types.ts';
import { appendGovernanceAuditLog } from '../security/governanceAudit.ts';
import { hashPassword, verifyPassword } from '../security/password.ts';
import {
  ALL_ACCOUNT_STATUSES,
  ALL_SRS_ROLES,
  normalizePhoneNumber,
  type AccountStatusValue,
  type SrsRoleValue,
} from '../validation/validators.ts';

export interface PublicUserAccount {
  user_id: string;
  full_name: string;
  email: string;
  phone: string;
  role: SrsRoleValue;
  account_status: AccountStatusValue;
  created_at: string;
}

export interface AdminUserDirectoryFilters {
  q?: string;
  role?: string;
  account_status?: string;
  sort?: string;
  page?: number;
  page_size?: number;
}

export interface AdminUserDirectoryResult {
  users: PublicUserAccount[];
  total: number;
  summary: {
    total_users: number;
    active_users: number;
    pending_users: number;
    suspended_users: number;
  };
  pagination: {
    page: number;
    page_size: number;
    total_pages: number;
  };
}

interface UserAccountRow extends PublicUserAccount {
  password_hash: string;
}

export class AuthServiceError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const NORMALIZED_PHONE_SQL = `CASE
  WHEN length(replace(replace(trim(phone), ' ', ''), '-', '')) = 11
       AND substr(replace(replace(trim(phone), ' ', ''), '-', ''), 1, 2) = '01'
  THEN '+880' || substr(replace(replace(trim(phone), ' ', ''), '-', ''), 2)
  WHEN length(replace(replace(trim(phone), ' ', ''), '-', '')) = 13
       AND substr(replace(replace(trim(phone), ' ', ''), '-', ''), 1, 4) = '8801'
  THEN '+' || replace(replace(trim(phone), ' ', ''), '-', '')
  ELSE replace(replace(trim(phone), ' ', ''), '-', '')
END`;

function escapeSqlLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, '\\$&');
}

function toPublicUser(row: UserAccountRow): PublicUserAccount {
  return {
    user_id: row.user_id,
    full_name: row.full_name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    account_status: row.account_status,
    created_at: row.created_at,
  };
}

async function findUserByEmail(
  db: AppDatabase,
  normalizedEmail: string
): Promise<UserAccountRow | undefined> {
  return db.get<UserAccountRow>(
    `SELECT user_id, full_name, email, phone, password_hash, role, account_status, created_at
     FROM user_accounts
     WHERE lower(email) = ?`,
    normalizedEmail
  );
}

async function findUserByPhone(
  db: AppDatabase,
  rawPhone: string
): Promise<UserAccountRow | undefined> {
  const normalizedPhone = normalizePhoneNumber(rawPhone);
  return db.get<UserAccountRow>(
    `SELECT user_id, full_name, email, phone, password_hash, role, account_status, created_at
     FROM user_accounts
     WHERE (${NORMALIZED_PHONE_SQL}) = ?`,
    normalizedPhone
  );
}

export async function getPublicUserById(
  db: AppDatabase,
  userId: string
): Promise<PublicUserAccount | null> {
  const row = await db.get<PublicUserAccount>(
    `SELECT user_id, full_name, email, phone, role, account_status, created_at
     FROM user_accounts
     WHERE user_id = ?`,
    userId
  );
  return row ?? null;
}

export async function needsAdminBootstrap(db: AppDatabase): Promise<boolean> {
  const row = await db.get<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM user_accounts WHERE role = 'administrator'`
  );
  return Number(row?.cnt ?? 0) === 0;
}

async function insertUserAccount(
  db: AppDatabase,
  input: {
    full_name: string;
    email: string;
    phone: string;
    password: string;
    role: SrsRoleValue;
    account_status: AccountStatusValue;
  }
): Promise<PublicUserAccount> {
  const fullName = input.full_name.trim();
  const email = input.email.trim().toLowerCase();
  const phone = normalizePhoneNumber(input.phone);

  if (await findUserByEmail(db, email)) {
    throw new AuthServiceError(409, 'DUPLICATE_EMAIL', 'An account with this email already exists.');
  }
  if (await findUserByPhone(db, phone)) {
    throw new AuthServiceError(409, 'DUPLICATE_PHONE', 'An account with this phone number already exists.');
  }

  const userId = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const passwordHash = hashPassword(input.password);
  const createdAt = new Date().toISOString();

  try {
    await db.run(
      `INSERT INTO user_accounts (
         user_id, full_name, email, phone, password_hash, role, account_status, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      userId,
      fullName,
      email,
      phone,
      passwordHash,
      input.role,
      input.account_status,
      createdAt
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    const pgConstraint = (err as { constraint?: unknown })?.constraint;
    if (msg.includes('user_accounts.email') || pgConstraint === 'user_accounts_email_key') {
      throw new AuthServiceError(409, 'DUPLICATE_EMAIL', 'An account with this email already exists.');
    }
    if (
      msg.includes('idx_user_accounts_normalized_phone') ||
      msg.includes('DUPLICATE_NORMALIZED_PHONE') ||
      msg.includes('user_accounts.phone') ||
      pgConstraint === 'idx_user_accounts_normalized_phone' ||
      isUniqueConstraintError(err)
    ) {
      if (await findUserByEmail(db, email)) {
        throw new AuthServiceError(409, 'DUPLICATE_EMAIL', 'An account with this email already exists.');
      }
      throw new AuthServiceError(409, 'DUPLICATE_PHONE', 'An account with this phone number already exists.');
    }
    throw err;
  }

  return {
    user_id: userId,
    full_name: fullName,
    email,
    phone,
    role: input.role,
    account_status: input.account_status,
    created_at: createdAt,
  };
}

export async function registerCitizen(
  db: AppDatabase,
  input: {
    full_name: string;
    email: string;
    phone: string;
    password: string;
    requestedRole?: unknown;
  }
): Promise<PublicUserAccount> {
  if (input.requestedRole !== undefined && input.requestedRole !== 'citizen') {
    throw new AuthServiceError(
      403,
      'ROLE_SELF_ASSIGNMENT_FORBIDDEN',
      'Public registration is restricted to Citizen accounts. Privileged roles require Administrator provisioning.'
    );
  }

  return insertUserAccount(db, {
    full_name: input.full_name,
    email: input.email,
    phone: input.phone,
    password: input.password,
    role: 'citizen',
    account_status: 'active',
  });
}

export async function bootstrapFirstAdministrator(
  db: AppDatabase,
  input: {
    full_name: string;
    email: string;
    phone: string;
    password: string;
  }
): Promise<PublicUserAccount> {
  const admin = await db.transaction(async (tx) => {
    if (!(await needsAdminBootstrap(tx))) {
      throw new AuthServiceError(
        409,
        'BOOTSTRAP_ALREADY_COMPLETED',
        'An Administrator account already exists. Sign in as Administrator to manage users.'
      );
    }

    return insertUserAccount(tx, {
      full_name: input.full_name,
      email: input.email,
      phone: input.phone,
      password: input.password,
      role: 'administrator',
      account_status: 'active',
    });
  });

  await appendGovernanceAuditLog(db, {
    actor_id: admin.user_id,
    actor_name: admin.full_name,
    actor_role: 'administrator',
    action_type: 'ADMIN_BOOTSTRAPPED',
    target_entity_type: 'user_account',
    target_entity_id: admin.user_id,
    summary: `Initial Administrator account created (${admin.full_name}, status: active)`,
  });

  return admin;
}

export async function authenticateUser(
  db: AppDatabase,
  emailRaw: string,
  password: string
): Promise<PublicUserAccount> {
  const email = emailRaw.trim().toLowerCase();
  const row = await findUserByEmail(db, email);

  if (!row || !verifyPassword(password, row.password_hash)) {
    throw new AuthServiceError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  if (row.account_status !== 'active') {
    throw new AuthServiceError(
      403,
      'ACCOUNT_INACTIVE',
      `Account is currently ${row.account_status}. Contact an Administrator.`
    );
  }

  return toPublicUser(row);
}

export async function listUsers(db: AppDatabase): Promise<PublicUserAccount[]> {
  return db.all<PublicUserAccount>(
    `SELECT user_id, full_name, email, phone, role, account_status, created_at
     FROM user_accounts
     ORDER BY created_at DESC, user_id DESC`
  );
}

export async function listAdminUsersDirectory(
  db: AppDatabase,
  filters?: AdminUserDirectoryFilters
): Promise<AdminUserDirectoryResult> {
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  const q = filters?.q?.trim() ?? '';
  if (q.length > 0) {
    const likeTerm = `%${escapeSqlLikePattern(q)}%`;
    conditions.push(
      "(upper(user_id) LIKE upper(?) ESCAPE '\\' OR lower(full_name) LIKE lower(?) ESCAPE '\\' OR lower(email) LIKE lower(?) ESCAPE '\\' OR phone LIKE ? ESCAPE '\\')"
    );
    params.push(likeTerm, likeTerm, likeTerm, likeTerm);
  }

  const roleFilter = filters?.role?.trim() ?? '';
  if (roleFilter && roleFilter !== 'all' && ALL_SRS_ROLES.includes(roleFilter as SrsRoleValue)) {
    conditions.push('role = ?');
    params.push(roleFilter);
  }

  const statusFilter = filters?.account_status?.trim() ?? '';
  if (
    statusFilter &&
    statusFilter !== 'all' &&
    ALL_ACCOUNT_STATUSES.includes(statusFilter as AccountStatusValue)
  ) {
    conditions.push('account_status = ?');
    params.push(statusFilter);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const sortMap: Record<string, string> = {
    newest: 'created_at DESC, user_id DESC',
    oldest: 'created_at ASC, user_id ASC',
    name_asc: 'lower(full_name) ASC, created_at DESC',
    name_desc: 'lower(full_name) DESC, created_at DESC',
    role_asc: 'role ASC, lower(full_name) ASC',
  };
  const orderBy = sortMap[filters?.sort?.trim() ?? 'newest'] ?? sortMap.newest;

  const pageSizeRaw = filters?.page_size ?? 25;
  const pageSize = Math.min(100, Math.max(1, Number.isFinite(pageSizeRaw) ? Math.floor(pageSizeRaw) : 25));

  const countRow = await db.get<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM user_accounts ${whereClause}`,
    ...params
  );
  const total = Number(countRow?.cnt ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const pageRaw = filters?.page ?? 1;
  const page = Math.min(totalPages, Math.max(1, Number.isFinite(pageRaw) ? Math.floor(pageRaw) : 1));
  const offset = (page - 1) * pageSize;

  const users = await db.all<PublicUserAccount>(
    `SELECT user_id, full_name, email, phone, role, account_status, created_at
     FROM user_accounts
     ${whereClause}
     ORDER BY ${orderBy}
     LIMIT ? OFFSET ?`,
    ...params,
    pageSize,
    offset
  );

  const summaryRow = await db.get<{
    total_users: number;
    active_users: number;
    pending_users: number;
    suspended_users: number;
  }>(
    `SELECT
       COUNT(*) AS total_users,
       COALESCE(SUM(CASE WHEN account_status = 'active' THEN 1 ELSE 0 END), 0) AS active_users,
       COALESCE(SUM(CASE WHEN account_status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_users,
       COALESCE(SUM(CASE WHEN account_status = 'suspended' THEN 1 ELSE 0 END), 0) AS suspended_users
     FROM user_accounts`
  );

  return {
    users,
    total,
    summary: {
      total_users: Number(summaryRow?.total_users ?? 0),
      active_users: Number(summaryRow?.active_users ?? 0),
      pending_users: Number(summaryRow?.pending_users ?? 0),
      suspended_users: Number(summaryRow?.suspended_users ?? 0),
    },
    pagination: {
      page,
      page_size: pageSize,
      total_pages: totalPages,
    },
  };
}

export async function createUserByAdmin(
  db: AppDatabase,
  input: {
    full_name: string;
    email: string;
    phone: string;
    password: string;
    role: unknown;
    account_status?: unknown;
  },
  actingAdmin?: PublicUserAccount
): Promise<PublicUserAccount> {
  if (typeof input.role !== 'string' || !ALL_SRS_ROLES.includes(input.role as SrsRoleValue)) {
    throw new AuthServiceError(400, 'INVALID_ROLE', 'Invalid SRS user role.');
  }

  const statusRaw = input.account_status ?? 'active';
  if (
    typeof statusRaw !== 'string' ||
    !ALL_ACCOUNT_STATUSES.includes(statusRaw as AccountStatusValue)
  ) {
    throw new AuthServiceError(400, 'INVALID_ACCOUNT_STATUS', 'Invalid account status.');
  }

  const created = await insertUserAccount(db, {
    full_name: input.full_name,
    email: input.email,
    phone: input.phone,
    password: input.password,
    role: input.role as SrsRoleValue,
    account_status: statusRaw as AccountStatusValue,
  });

  await appendGovernanceAuditLog(db, {
    actor_id: actingAdmin?.user_id ?? 'system_admin',
    actor_name: actingAdmin?.full_name ?? 'System Administrator',
    actor_role: actingAdmin?.role ?? 'administrator',
    action_type: 'USER_CREATED',
    target_entity_type: 'user_account',
    target_entity_id: created.user_id,
    summary: `Created account ${created.full_name} (${created.user_id}) with role=${created.role}, status=${created.account_status}`,
  });

  return created;
}

export async function updateUserByAdmin(
  db: AppDatabase,
  targetUserId: string,
  actingAdminId: string,
  patch: {
    role?: unknown;
    account_status?: unknown;
  },
  actingAdmin?: PublicUserAccount
): Promise<PublicUserAccount> {
  const existing = await getPublicUserById(db, targetUserId);
  if (!existing) {
    throw new AuthServiceError(404, 'USER_NOT_FOUND', 'Target user account not found.');
  }

  let nextRole = existing.role;
  let nextStatus = existing.account_status;

  if (patch.role !== undefined) {
    if (typeof patch.role !== 'string' || !ALL_SRS_ROLES.includes(patch.role as SrsRoleValue)) {
      throw new AuthServiceError(400, 'INVALID_ROLE', 'Invalid SRS user role.');
    }
    nextRole = patch.role as SrsRoleValue;
  }

  if (patch.account_status !== undefined) {
    if (
      typeof patch.account_status !== 'string' ||
      !ALL_ACCOUNT_STATUSES.includes(patch.account_status as AccountStatusValue)
    ) {
      throw new AuthServiceError(400, 'INVALID_ACCOUNT_STATUS', 'Invalid account status.');
    }
    nextStatus = patch.account_status as AccountStatusValue;
  }

  if (targetUserId === actingAdminId) {
    if (nextRole !== existing.role) {
      throw new AuthServiceError(
        403,
        'SELF_ROLE_CHANGE_FORBIDDEN',
        'Administrators cannot change or demote their own role.'
      );
    }
    if (nextStatus !== 'active') {
      throw new AuthServiceError(
        403,
        'SELF_SUSPEND_FORBIDDEN',
        'Administrators cannot suspend or deactivate their own active session.'
      );
    }
  }

  if (
    existing.role === 'administrator' &&
    existing.account_status === 'active' &&
    (nextRole !== 'administrator' || nextStatus !== 'active')
  ) {
    const activeAdmins = await db.get<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM user_accounts WHERE role = 'administrator' AND account_status = 'active'`
    );
    if (Number(activeAdmins?.cnt ?? 0) <= 1) {
      throw new AuthServiceError(
        409,
        'LAST_ACTIVE_ADMIN',
        'Cannot demote or suspend the sole active Administrator.'
      );
    }
  }

  await db.run(
    `UPDATE user_accounts SET role = ?, account_status = ? WHERE user_id = ?`,
    nextRole,
    nextStatus,
    targetUserId
  );

  const roleChanged = nextRole !== existing.role;
  const statusChanged = nextStatus !== existing.account_status;
  if (roleChanged || statusChanged) {
    const actorRecord =
      actingAdmin ?? (actingAdminId ? await getPublicUserById(db, actingAdminId) : null);
    const changes: string[] = [];
    if (roleChanged) changes.push(`role: ${existing.role} -> ${nextRole}`);
    if (statusChanged) changes.push(`status: ${existing.account_status} -> ${nextStatus}`);

    const actionType =
      roleChanged && !statusChanged
        ? 'USER_ROLE_CHANGED'
        : !roleChanged && statusChanged
          ? 'USER_STATUS_CHANGED'
          : 'USER_UPDATED';

    await appendGovernanceAuditLog(db, {
      actor_id: actorRecord?.user_id ?? (actingAdminId || 'system_admin'),
      actor_name: actorRecord?.full_name ?? 'System Administrator',
      actor_role: actorRecord?.role ?? 'administrator',
      action_type: actionType,
      target_entity_type: 'user_account',
      target_entity_id: targetUserId,
      summary: `Updated ${existing.full_name} (${targetUserId}): ${changes.join('; ')}`,
    });
  }

  return {
    ...existing,
    role: nextRole,
    account_status: nextStatus,
  };
}
