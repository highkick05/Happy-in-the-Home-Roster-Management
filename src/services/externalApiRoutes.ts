import crypto from "crypto";
import type { Express, Request, Response, NextFunction } from "express";
import type Database from "better-sqlite3";
import rateLimit from "express-rate-limit";

export const VALID_API_SCOPES = [
  "clients:read",
  "staff:read",
  "providers:read",
  "suppliers:read",
] as const;
export type ApiScope = (typeof VALID_API_SCOPES)[number];

interface RegisterExternalApiDeps {
  authenticateToken: (req: any, res: any, next: NextFunction) => void;
  requireAdmin: (req: any, res: any, next: NextFunction) => void;
  logger: {
    info: (...args: any[]) => void;
    warn: (...args: any[]) => void;
    error: (...args: any[]) => void;
  };
}

interface FieldSpec {
  field: string;
  type: string;
  nullable: boolean;
  description: string;
}

const CLIENT_FIELD_SPECS: FieldSpec[] = [
  { field: "id", type: "integer", nullable: false, description: "Unique client record ID." },
  { field: "first_name", type: "string", nullable: false, description: "Client first name." },
  { field: "last_name", type: "string", nullable: false, description: "Client last name." },
  { field: "full_name", type: "string", nullable: false, description: "Combined first and last name." },
  { field: "status", type: "string", nullable: false, description: "Client status (e.g. ACTIVE, INACTIVE)." },
  { field: "contact_email", type: "string", nullable: true, description: "Primary contact email address." },
  { field: "contact_phone", type: "string", nullable: true, description: "Primary contact phone number." },
  { field: "address", type: "string", nullable: true, description: "Residential street address." },
  { field: "dob", type: "string", nullable: true, description: "Date of birth (YYYY-MM-DD when recorded)." },
  { field: "funding_type", type: "string", nullable: true, description: "Primary funding program code (e.g. NDIS, HOME_CARE, PRIVATE)." },
  { field: "home_care_sub_type", type: "string", nullable: true, description: "Home Care / Support at Home sub-type (e.g. HCP, SAH, CHSP)." },
  { field: "home_care_level_or_class", type: "string", nullable: true, description: "Home Care package level or classification." },
  { field: "ndis_number", type: "string", nullable: true, description: "NDIS participant number (if applicable)." },
  { field: "my_aged_care_id", type: "string", nullable: true, description: "My Aged Care ID (if applicable)." },
  { field: "provider_id", type: "integer", nullable: true, description: "Linked plan manager / provider ID." },
  { field: "provider_name", type: "string", nullable: true, description: "Linked plan manager / provider company name." },
  { field: "care_coordinator_id", type: "integer", nullable: true, description: "Assigned care coordinator staff user ID." },
  { field: "care_coordinator_name", type: "string", nullable: true, description: "Assigned care coordinator full name, or null if unassigned." },
  { field: "representative_name", type: "string", nullable: true, description: "Authorised representative or next-of-kin name." },
  { field: "representative_phone", type: "string", nullable: true, description: "Authorised representative phone number." },
  { field: "representative_email", type: "string", nullable: true, description: "Authorised representative email address." },
  { field: "joined_date", type: "string", nullable: true, description: "Client onboarding / joined date." },
];

const STAFF_FIELD_SPECS: FieldSpec[] = [
  { field: "id", type: "integer", nullable: false, description: "Unique staff user ID." },
  { field: "first_name", type: "string", nullable: true, description: "Staff first name." },
  { field: "last_name", type: "string", nullable: true, description: "Staff last name." },
  { field: "full_name", type: "string", nullable: false, description: "Combined first and last name." },
  { field: "email", type: "string", nullable: false, description: "Staff work email address." },
  { field: "phone", type: "string", nullable: true, description: "Staff contact phone number." },
  { field: "role", type: "string", nullable: false, description: "Portal access role (ADMIN or STAFF)." },
  { field: "status", type: "string", nullable: false, description: "Employment status (e.g. ACTIVE, INACTIVE, SUSPENDED)." },
  { field: "primary_position", type: "string", nullable: true, description: "Primary job title / care role." },
  { field: "additional_positions", type: "string[]", nullable: false, description: "Array of any secondary positions held." },
  { field: "joined_date", type: "string", nullable: true, description: "Date staff member joined." },
  { field: "is_external", type: "boolean", nullable: false, description: "True if staff member is an external/contractor worker." },
  { field: "external_provider", type: "string", nullable: true, description: "External contractor platform/provider (when is_external is true)." },
];

const PROVIDER_FIELD_SPECS: FieldSpec[] = [
  { field: "id", type: "integer", nullable: false, description: "Unique provider record ID." },
  { field: "company_name", type: "string", nullable: false, description: "Provider / plan manager company name." },
  { field: "contact_name", type: "string", nullable: true, description: "Primary contact person name." },
  { field: "email", type: "string", nullable: true, description: "Primary contact email address." },
  { field: "phone", type: "string", nullable: true, description: "Primary contact phone number." },
  { field: "address", type: "string", nullable: true, description: "Provider business street address." },
  { field: "provider_type", type: "string", nullable: true, description: "Provider program type (e.g. NDIS, HOME_CARE)." },
  { field: "status", type: "string", nullable: false, description: "Provider status (e.g. ACTIVE, SUSPENDED)." },
  { field: "joined_date", type: "string", nullable: true, description: "Date provider was added/onboarded." },
];

const SUPPLIER_FIELD_SPECS: FieldSpec[] = [
  { field: "id", type: "integer", nullable: false, description: "Unique supplier record ID." },
  { field: "company_name", type: "string", nullable: false, description: "Supplier / contractor company name." },
  { field: "contact_name", type: "string", nullable: true, description: "Primary contact person name." },
  { field: "email", type: "string", nullable: true, description: "Primary contact email address." },
  { field: "phone", type: "string", nullable: true, description: "Primary contact phone number." },
  { field: "address", type: "string", nullable: true, description: "Supplier business street address." },
  { field: "supplier_type", type: "string", nullable: true, description: "Supplier trade or service category." },
  { field: "abn", type: "string", nullable: true, description: "Australian Business Number (ABN)." },
  { field: "status", type: "string", nullable: false, description: "Supplier status (e.g. ACTIVE, SUSPENDED)." },
  { field: "joined_date", type: "string", nullable: true, description: "Date supplier was added/onboarded." },
];

const EXCLUDED_SENSITIVE_FIELDS = {
  clients: [
    "care_plan_details (internal clinical notes)",
    "care_coordination_fee / management_fee / billing_tier",
    "ndis_agreement_budget / rollover balances / internal consumptions",
    "sharepoint_folder_id / sharepoint_folder_name",
  ],
  staff: [
    "password_hash",
    "tax_number (TFN)",
    "bank_name / bank_bsb / bank_acc",
    "super_fund_name / super_member_number",
    "xero_employee_id / award pay rate IDs",
    "dob / address / emergency_contact",
  ],
  providers: [
    "management_fee (internal commercial rate)",
    "can_email_invoices (internal invoice routing flag)",
    "submission_method (internal claims portal setting)",
    "is_test_mode_enabled (internal integration flag)",
  ],
  suppliers: [
    "bank_name / bank_account_name / bank_bsb / bank_acc",
    "default_expense_account_code (internal accounting code)",
    "xero_contact_id (internal Xero linkage)",
    "auto_send_remittance (internal remittance automation flag)",
  ],
};

function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey, "utf8").digest("hex");
}

function encryptApiKey(rawKey: string, secretKey32: Buffer): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", secretKey32, iv);
  const encrypted = Buffer.concat([cipher.update(rawKey, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

function decryptApiKey(payload: string, secretKey32: Buffer): string | null {
  try {
    const parts = String(payload || "").split(":");
    if (parts.length !== 3) return null;
    const [ivHex, tagHex, dataHex] = parts;
    const iv = Buffer.from(ivHex, "hex");
    const authTag = Buffer.from(tagHex, "hex");
    const encrypted = Buffer.from(dataHex, "hex");
    if (iv.length !== 12 || authTag.length !== 16 || encrypted.length === 0) return null;
    const decipher = crypto.createDecipheriv("aes-256-gcm", secretKey32, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

function safeCompareHexHash(aHex: string, bHex: string): boolean {
  try {
    const aBuf = Buffer.from(aHex, "hex");
    const bBuf = Buffer.from(bHex, "hex");
    if (aBuf.length !== bBuf.length || aBuf.length === 0) return false;
    return crypto.timingSafeEqual(aBuf, bBuf);
  } catch {
    return false;
  }
}

function parseJsonStringArray(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item).trim()).filter(Boolean);
      }
    } catch {
      return [];
    }
  }
  return [];
}

function sanitizeScopes(input: unknown): ApiScope[] {
  const arr = parseJsonStringArray(input);
  const validSet = new Set<string>(VALID_API_SCOPES);
  const filtered = Array.from(new Set(arr.filter((s) => validSet.has(s)))) as ApiScope[];
  return filtered;
}

function sanitizeAllowedOrigins(input: unknown): { origins: string[]; invalid: string[] } {
  const rawList = Array.isArray(input)
    ? input.map((v) => String(v || "").trim()).filter(Boolean)
    : typeof input === "string"
      ? input
          .split(/[\n,]+/)
          .map((v) => v.trim())
          .filter(Boolean)
      : [];

  const origins: string[] = [];
  const invalid: string[] = [];

  for (const item of rawList) {
    if (item === "*") {
      invalid.push("* (wildcard origins are not permitted for authenticated API keys)");
      continue;
    }
    try {
      const parsed = new URL(item);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        invalid.push(item);
        continue;
      }
      const normalized = `${parsed.protocol}//${parsed.host}`;
      if (!origins.includes(normalized)) {
        origins.push(normalized);
      }
    } catch {
      invalid.push(item);
    }
  }

  return { origins, invalid };
}

function extractApiKeyFromRequest(req: Request): string | null {
  const xApiKey = req.headers["x-api-key"];
  if (typeof xApiKey === "string" && xApiKey.trim()) {
    return xApiKey.trim();
  }
  const authHeader = req.headers["authorization"];
  if (typeof authHeader === "string" && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  return null;
}

function isSameOriginRequest(req: Request, originHeader: string): boolean {
  try {
    const parsedOrigin = new URL(originHeader);
    const forwardedHost = String(req.headers["x-forwarded-host"] || "").split(",")[0].trim();
    const hostHeader = forwardedHost || String(req.headers["host"] || "").trim();
    if (!hostHeader) return false;
    return parsedOrigin.host.toLowerCase() === hostHeader.toLowerCase();
  } catch {
    return false;
  }
}

function parsePagination(req: Request): { limit: number; offset: number } {
  const rawLimit = Number.parseInt(String(req.query.limit ?? "100"), 10);
  const rawOffset = Number.parseInt(String(req.query.offset ?? "0"), 10);
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 500) : 100;
  const offset = Number.isFinite(rawOffset) ? Math.max(rawOffset, 0) : 0;
  return { limit, offset };
}

function buildApiSpec(baseUrl: string) {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  return {
    version: "v1",
    name: "Happy in the Home External Directory API",
    base_url: `${cleanBase}/api/v1`,
    authentication: {
      methods: [
        { header: "Authorization", format: "Bearer <YOUR_API_KEY>" },
        { header: "X-API-Key", format: "<YOUR_API_KEY>" },
      ],
      recommended_usage:
        "Call from your other webapp's backend server with the API key stored in server environment variables. Browser cross-origin calls require adding the exact webapp origin to the key's Allowed Origins list.",
    },
    rate_limit: {
      max_requests: 120,
      window_seconds: 60,
      headers: ["RateLimit-Limit", "RateLimit-Remaining", "RateLimit-Reset"],
    },
    scopes: [
      {
        scope: "clients:read",
        description: "Read-only access to client directory records (GET /api/v1/clients and /api/v1/clients/:id).",
      },
      {
        scope: "staff:read",
        description: "Read-only access to staff directory records (GET /api/v1/staff and /api/v1/staff/:id).",
      },
      {
        scope: "providers:read",
        description: "Read-only access to provider / plan manager directory records (GET /api/v1/providers and /api/v1/providers/:id).",
      },
      {
        scope: "suppliers:read",
        description: "Read-only access to supplier directory records (GET /api/v1/suppliers and /api/v1/suppliers/:id).",
      },
    ],
    endpoints: [
      {
        method: "GET",
        path: "/api/v1/health",
        full_url: `${cleanBase}/api/v1/health`,
        required_scope: "any valid API key",
        summary: "Verify API key validity, active scopes, and server reachability.",
        query_params: [],
      },
      {
        method: "GET",
        path: "/api/v1/schema",
        full_url: `${cleanBase}/api/v1/schema`,
        required_scope: "any valid API key",
        summary: "Return this machine-readable API specification and available fields.",
        query_params: [],
      },
      {
        method: "GET",
        path: "/api/v1/clients",
        full_url: `${cleanBase}/api/v1/clients`,
        required_scope: "clients:read",
        summary: "List clients with optional filtering and pagination.",
        query_params: [
          { name: "status", type: "string", description: "Filter by status: ACTIVE, INACTIVE, or ALL (default: ALL)." },
          { name: "funding_type", type: "string", description: "Filter by funding type (e.g. NDIS, HOME_CARE, or 'Home Care')." },
          { name: "care_coordinator_id", type: "integer", description: "Filter by assigned care coordinator staff ID (or 'unassigned')." },
          { name: "search", type: "string", description: "Case-insensitive search across name, email, phone, NDIS number, or MAC ID." },
          { name: "limit", type: "integer", description: "Max records per page (1-500, default: 100)." },
          { name: "offset", type: "integer", description: "Number of records to skip for pagination (default: 0)." },
        ],
      },
      {
        method: "GET",
        path: "/api/v1/clients/:id",
        full_url: `${cleanBase}/api/v1/clients/:id`,
        required_scope: "clients:read",
        summary: "Retrieve a single client record by numeric ID.",
        query_params: [],
      },
      {
        method: "GET",
        path: "/api/v1/staff",
        full_url: `${cleanBase}/api/v1/staff`,
        required_scope: "staff:read",
        summary: "List staff members with optional filtering and pagination.",
        query_params: [
          { name: "status", type: "string", description: "Filter by status: ACTIVE, INACTIVE, SUSPENDED, or ALL (default: ALL)." },
          { name: "role", type: "string", description: "Filter by role: ADMIN or STAFF." },
          { name: "position", type: "string", description: "Filter by primary or additional position name." },
          { name: "search", type: "string", description: "Case-insensitive search across name, email, phone, or position." },
          { name: "limit", type: "integer", description: "Max records per page (1-500, default: 100)." },
          { name: "offset", type: "integer", description: "Number of records to skip for pagination (default: 0)." },
        ],
      },
      {
        method: "GET",
        path: "/api/v1/staff/:id",
        full_url: `${cleanBase}/api/v1/staff/:id`,
        required_scope: "staff:read",
        summary: "Retrieve a single staff member record by numeric ID.",
        query_params: [],
      },
      {
        method: "GET",
        path: "/api/v1/providers",
        full_url: `${cleanBase}/api/v1/providers`,
        required_scope: "providers:read",
        summary: "List providers / plan managers with optional filtering and pagination.",
        query_params: [
          { name: "status", type: "string", description: "Filter by status: ACTIVE, SUSPENDED, or ALL (default: ALL)." },
          { name: "provider_type", type: "string", description: "Filter by provider type (e.g. NDIS, HOME_CARE, or 'Home Care')." },
          { name: "search", type: "string", description: "Case-insensitive search across company name, contact name, email, phone, or address." },
          { name: "limit", type: "integer", description: "Max records per page (1-500, default: 100)." },
          { name: "offset", type: "integer", description: "Number of records to skip for pagination (default: 0)." },
        ],
      },
      {
        method: "GET",
        path: "/api/v1/providers/:id",
        full_url: `${cleanBase}/api/v1/providers/:id`,
        required_scope: "providers:read",
        summary: "Retrieve a single provider record by numeric ID.",
        query_params: [],
      },
      {
        method: "GET",
        path: "/api/v1/suppliers",
        full_url: `${cleanBase}/api/v1/suppliers`,
        required_scope: "suppliers:read",
        summary: "List suppliers with optional filtering and pagination.",
        query_params: [
          { name: "status", type: "string", description: "Filter by status: ACTIVE, SUSPENDED, or ALL (default: ALL)." },
          { name: "supplier_type", type: "string", description: "Filter by supplier category / trade type." },
          { name: "search", type: "string", description: "Case-insensitive search across company name, contact name, email, phone, address, or ABN." },
          { name: "limit", type: "integer", description: "Max records per page (1-500, default: 100)." },
          { name: "offset", type: "integer", description: "Number of records to skip for pagination (default: 0)." },
        ],
      },
      {
        method: "GET",
        path: "/api/v1/suppliers/:id",
        full_url: `${cleanBase}/api/v1/suppliers/:id`,
        required_scope: "suppliers:read",
        summary: "Retrieve a single supplier record by numeric ID.",
        query_params: [],
      },
    ],
    response_envelope: {
      list: {
        data: ["...records"],
        meta: {
          total: 42,
          count: 42,
          limit: 100,
          offset: 0,
          timestamp: "2026-01-01T00:00:00.000Z",
        },
      },
      single: {
        data: "{ ...record }",
        meta: {
          timestamp: "2026-01-01T00:00:00.000Z",
        },
      },
    },
    resources: {
      clients: {
        fields: CLIENT_FIELD_SPECS,
        excluded_sensitive_fields: EXCLUDED_SENSITIVE_FIELDS.clients,
      },
      staff: {
        fields: STAFF_FIELD_SPECS,
        excluded_sensitive_fields: EXCLUDED_SENSITIVE_FIELDS.staff,
      },
      providers: {
        fields: PROVIDER_FIELD_SPECS,
        excluded_sensitive_fields: EXCLUDED_SENSITIVE_FIELDS.providers,
      },
      suppliers: {
        fields: SUPPLIER_FIELD_SPECS,
        excluded_sensitive_fields: EXCLUDED_SENSITIVE_FIELDS.suppliers,
      },
    },
  };
}

export function registerExternalApiRoutes(
  app: Express,
  db: Database.Database,
  deps: RegisterExternalApiDeps,
) {
  const { authenticateToken, requireAdmin, logger } = deps;

  // Ensure api_keys table exists (with encrypted_key for admin 1-click copy/reveal)
  db.exec(`
    CREATE TABLE IF NOT EXISTS api_keys (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      key_prefix TEXT NOT NULL,
      key_hash TEXT UNIQUE NOT NULL,
      encrypted_key TEXT,
      scopes_json TEXT NOT NULL DEFAULT '["clients:read","staff:read"]',
      allowed_origins_json TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT,
      last_used_at TEXT,
      request_count INTEGER NOT NULL DEFAULT 0,
      created_by INTEGER,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS api_key_vault_meta (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      cipher_secret TEXT NOT NULL
    );
  `);

  const existingApiKeyCols = (
    db.prepare("PRAGMA table_info(api_keys)").all() as Array<{ name: string }>
  ).map((c) => c.name);
  if (!existingApiKeyCols.includes("encrypted_key")) {
    db.exec("ALTER TABLE api_keys ADD COLUMN encrypted_key TEXT");
  }

  // Resolve deterministic 32-byte AES-256-GCM key from server env or generated server-side vault row
  const resolveVaultKey32 = (): Buffer => {
    const envSecret = (
      process.env.API_KEY_ENCRYPTION_SECRET ||
      process.env.JWT_SECRET ||
      ""
    ).trim();
    if (envSecret) {
      return crypto.createHash("sha256").update(envSecret, "utf8").digest();
    }
    const row = db
      .prepare("SELECT cipher_secret FROM api_key_vault_meta WHERE id = 1")
      .get() as { cipher_secret?: string } | undefined;
    if (row?.cipher_secret) {
      return crypto.createHash("sha256").update(row.cipher_secret, "utf8").digest();
    }
    const generated = crypto.randomBytes(32).toString("hex");
    db.prepare(
      "INSERT OR IGNORE INTO api_key_vault_meta (id, cipher_secret) VALUES (1, ?)",
    ).run(generated);
    const saved = db
      .prepare("SELECT cipher_secret FROM api_key_vault_meta WHERE id = 1")
      .get() as { cipher_secret: string };
    return crypto.createHash("sha256").update(saved.cipher_secret, "utf8").digest();
  };

  const vaultKey32 = resolveVaultKey32();

  // Safe query helpers that respect existing DB columns and return only allowlisted fields
  const getTableCols = (table: "clients" | "users" | "providers" | "contractors"): Set<string> => {
    const rows = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    return new Set(rows.map((r) => r.name));
  };

  const querySanitizedClients = (opts: {
    id?: number;
    status?: string;
    fundingType?: string;
    careCoordinatorId?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }) => {
    const cols = getTableCols("clients");
    const col = (name: string, fallback = "NULL") =>
      cols.has(name) ? `c.${name}` : `${fallback} AS ${name}`;

    const whereClauses: string[] = [];
    const params: any[] = [];

    if (opts.id !== undefined) {
      whereClauses.push("c.id = ?");
      params.push(opts.id);
    }

    if (opts.status && opts.status.toUpperCase() !== "ALL") {
      if (cols.has("status")) {
        whereClauses.push("UPPER(COALESCE(c.status, 'ACTIVE')) = ?");
        params.push(opts.status.toUpperCase());
      }
    }

    if (opts.fundingType && cols.has("funding_type")) {
      whereClauses.push(
        "REPLACE(REPLACE(LOWER(COALESCE(c.funding_type, '')), '_', ' '), '-', ' ') = REPLACE(REPLACE(LOWER(?), '_', ' '), '-', ' ')",
      );
      params.push(opts.fundingType.trim());
    }

    if (opts.careCoordinatorId && cols.has("care_coordinator_id")) {
      if (opts.careCoordinatorId.toLowerCase() === "unassigned") {
        whereClauses.push("c.care_coordinator_id IS NULL");
      } else {
        const ccId = Number.parseInt(opts.careCoordinatorId, 10);
        if (Number.isFinite(ccId)) {
          whereClauses.push("c.care_coordinator_id = ?");
          params.push(ccId);
        }
      }
    }

    if (opts.search && opts.search.trim()) {
      const pattern = `%${opts.search.trim().toLowerCase()}%`;
      const searchParts = [
        "LOWER(COALESCE(c.first_name, '')) LIKE ?",
        "LOWER(COALESCE(c.last_name, '')) LIKE ?",
        "LOWER(TRIM(COALESCE(c.first_name, '') || ' ' || COALESCE(c.last_name, ''))) LIKE ?",
      ];
      params.push(pattern, pattern, pattern);
      if (cols.has("contact_email")) {
        searchParts.push("LOWER(COALESCE(c.contact_email, '')) LIKE ?");
        params.push(pattern);
      }
      if (cols.has("contact_phone")) {
        searchParts.push("LOWER(COALESCE(c.contact_phone, '')) LIKE ?");
        params.push(pattern);
      }
      if (cols.has("ndis_number")) {
        searchParts.push("LOWER(COALESCE(c.ndis_number, '')) LIKE ?");
        params.push(pattern);
      }
      if (cols.has("my_aged_care_id")) {
        searchParts.push("LOWER(COALESCE(c.my_aged_care_id, '')) LIKE ?");
        params.push(pattern);
      }
      whereClauses.push(`(${searchParts.join(" OR ")})`);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";
    const ccJoin = cols.has("care_coordinator_id")
      ? "LEFT JOIN users cc ON c.care_coordinator_id = cc.id"
      : "LEFT JOIN users cc ON 1 = 0";
    const providerJoin = cols.has("provider_id")
      ? "LEFT JOIN providers p ON c.provider_id = p.id"
      : "LEFT JOIN providers p ON 1 = 0";

    const countRow = db
      .prepare(`SELECT COUNT(*) AS total FROM clients c ${whereSql}`)
      .get(...params) as { total: number };

    const selectSql = `
      SELECT
        c.id,
        c.first_name,
        c.last_name,
        ${col("status", "'ACTIVE'")},
        ${col("contact_email")},
        ${col("contact_phone")},
        ${col("address")},
        ${col("dob")},
        ${col("funding_type")},
        ${col("home_care_sub_type")},
        ${col("home_care_level_or_class")},
        ${col("ndis_number")},
        ${col("my_aged_care_id")},
        ${col("provider_id")},
        p.company_name AS provider_name,
        ${col("care_coordinator_id")},
        NULLIF(TRIM(COALESCE(cc.first_name, '') || ' ' || COALESCE(cc.last_name, '')), '') AS care_coordinator_name,
        ${col("representative_name")},
        ${col("representative_phone")},
        ${col("representative_email")},
        ${col("joined_date")}
      FROM clients c
      ${providerJoin}
      ${ccJoin}
      ${whereSql}
      ORDER BY LOWER(COALESCE(c.first_name, '')), LOWER(COALESCE(c.last_name, '')), c.id ASC
      ${opts.limit !== undefined ? "LIMIT ? OFFSET ?" : ""}
    `;

    const queryParams =
      opts.limit !== undefined ? [...params, opts.limit, opts.offset ?? 0] : params;
    const rows = db.prepare(selectSql).all(...queryParams) as any[];

    const formatted = rows.map((r) => ({
      id: r.id,
      first_name: r.first_name ?? "",
      last_name: r.last_name ?? "",
      full_name: [r.first_name, r.last_name].filter(Boolean).join(" ").trim(),
      status: r.status || "ACTIVE",
      contact_email: r.contact_email || null,
      contact_phone: r.contact_phone || null,
      address: r.address || null,
      dob: r.dob || null,
      funding_type: r.funding_type || null,
      home_care_sub_type: r.home_care_sub_type || null,
      home_care_level_or_class: r.home_care_level_or_class || null,
      ndis_number: r.ndis_number || null,
      my_aged_care_id: r.my_aged_care_id || null,
      provider_id: r.provider_id ?? null,
      provider_name: r.provider_name || null,
      care_coordinator_id: r.care_coordinator_id ?? null,
      care_coordinator_name: r.care_coordinator_name || null,
      representative_name: r.representative_name || null,
      representative_phone: r.representative_phone || null,
      representative_email: r.representative_email || null,
      joined_date: r.joined_date || null,
    }));

    return { total: Number(countRow?.total ?? formatted.length), data: formatted };
  };

  const querySanitizedStaff = (opts: {
    id?: number;
    status?: string;
    role?: string;
    position?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }) => {
    const cols = getTableCols("users");
    const col = (name: string, fallback = "NULL") =>
      cols.has(name) ? `u.${name}` : `${fallback} AS ${name}`;

    const whereClauses: string[] = [];
    const params: any[] = [];

    if (opts.id !== undefined) {
      whereClauses.push("u.id = ?");
      params.push(opts.id);
    }

    if (opts.status && opts.status.toUpperCase() !== "ALL" && cols.has("status")) {
      whereClauses.push("UPPER(COALESCE(u.status, 'ACTIVE')) = ?");
      params.push(opts.status.toUpperCase());
    }

    if (opts.role) {
      whereClauses.push("UPPER(COALESCE(u.role, '')) = ?");
      params.push(opts.role.trim().toUpperCase());
    }

    if (opts.position && opts.position.trim()) {
      const posPattern = `%${opts.position.trim().toLowerCase()}%`;
      const posChecks: string[] = [];
      if (cols.has("primary_position")) {
        posChecks.push("LOWER(COALESCE(u.primary_position, '')) LIKE ?");
        params.push(posPattern);
      }
      if (cols.has("additional_positions")) {
        posChecks.push("LOWER(COALESCE(u.additional_positions, '')) LIKE ?");
        params.push(posPattern);
      }
      if (posChecks.length > 0) {
        whereClauses.push(`(${posChecks.join(" OR ")})`);
      }
    }

    if (opts.search && opts.search.trim()) {
      const pattern = `%${opts.search.trim().toLowerCase()}%`;
      const searchParts = [
        "LOWER(COALESCE(u.first_name, '')) LIKE ?",
        "LOWER(COALESCE(u.last_name, '')) LIKE ?",
        "LOWER(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, ''))) LIKE ?",
        "LOWER(COALESCE(u.email, '')) LIKE ?",
      ];
      params.push(pattern, pattern, pattern, pattern);
      if (cols.has("phone")) {
        searchParts.push("LOWER(COALESCE(u.phone, '')) LIKE ?");
        params.push(pattern);
      }
      if (cols.has("primary_position")) {
        searchParts.push("LOWER(COALESCE(u.primary_position, '')) LIKE ?");
        params.push(pattern);
      }
      whereClauses.push(`(${searchParts.join(" OR ")})`);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

    const countRow = db
      .prepare(`SELECT COUNT(*) AS total FROM users u ${whereSql}`)
      .get(...params) as { total: number };

    const joinedDateExpr = cols.has("joined_date")
      ? `COALESCE(
          NULLIF(u.joined_date, ''),
          (SELECT date(MIN(s.start_time)) FROM shifts s WHERE s.staff_id = u.id),
          ${cols.has("created_at") ? "date(u.created_at)" : "NULL"}
        ) AS joined_date`
      : `${cols.has("created_at") ? "date(u.created_at)" : "NULL"} AS joined_date`;

    const selectSql = `
      SELECT
        u.id,
        u.first_name,
        u.last_name,
        u.email,
        ${col("phone")},
        u.role,
        ${col("status", "'ACTIVE'")},
        ${col("primary_position")},
        ${col("additional_positions", "'[]'")},
        ${joinedDateExpr},
        ${col("is_external", "0")},
        ${col("external_provider")}
      FROM users u
      ${whereSql}
      ORDER BY LOWER(COALESCE(u.first_name, '')), LOWER(COALESCE(u.last_name, '')), u.id ASC
      ${opts.limit !== undefined ? "LIMIT ? OFFSET ?" : ""}
    `;

    const queryParams =
      opts.limit !== undefined ? [...params, opts.limit, opts.offset ?? 0] : params;
    const rows = db.prepare(selectSql).all(...queryParams) as any[];

    const formatted = rows.map((r) => {
      const isExternal = Boolean(Number(r.is_external));
      return {
        id: r.id,
        first_name: r.first_name || null,
        last_name: r.last_name || null,
        full_name: [r.first_name, r.last_name].filter(Boolean).join(" ").trim() || r.email || "",
        email: r.email,
        phone: r.phone || null,
        role: r.role,
        status: r.status || "ACTIVE",
        primary_position: r.primary_position || null,
        additional_positions: parseJsonStringArray(r.additional_positions),
        joined_date: r.joined_date || null,
        is_external: isExternal,
        external_provider: isExternal ? r.external_provider || null : null,
      };
    });

    return { total: Number(countRow?.total ?? formatted.length), data: formatted };
  };

  const querySanitizedProviders = (opts: {
    id?: number;
    status?: string;
    providerType?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }) => {
    const cols = getTableCols("providers");
    const col = (name: string, fallback = "NULL") =>
      cols.has(name) ? `p.${name}` : `${fallback} AS ${name}`;

    const whereClauses: string[] = [];
    const params: any[] = [];

    if (opts.id !== undefined) {
      whereClauses.push("p.id = ?");
      params.push(opts.id);
    }

    if (opts.status && opts.status.toUpperCase() !== "ALL" && cols.has("status")) {
      whereClauses.push("UPPER(COALESCE(p.status, 'ACTIVE')) = ?");
      params.push(opts.status.toUpperCase());
    }

    if (opts.providerType && cols.has("provider_type")) {
      whereClauses.push(
        "REPLACE(REPLACE(LOWER(COALESCE(p.provider_type, '')), '_', ' '), '-', ' ') = REPLACE(REPLACE(LOWER(?), '_', ' '), '-', ' ')",
      );
      params.push(opts.providerType.trim());
    }

    if (opts.search && opts.search.trim()) {
      const pattern = `%${opts.search.trim().toLowerCase()}%`;
      const searchParts = ["LOWER(COALESCE(p.company_name, '')) LIKE ?"];
      params.push(pattern);
      if (cols.has("contact_name")) {
        searchParts.push("LOWER(COALESCE(p.contact_name, '')) LIKE ?");
        params.push(pattern);
      }
      if (cols.has("email")) {
        searchParts.push("LOWER(COALESCE(p.email, '')) LIKE ?");
        params.push(pattern);
      }
      if (cols.has("phone")) {
        searchParts.push("LOWER(COALESCE(p.phone, '')) LIKE ?");
        params.push(pattern);
      }
      if (cols.has("address")) {
        searchParts.push("LOWER(COALESCE(p.address, '')) LIKE ?");
        params.push(pattern);
      }
      whereClauses.push(`(${searchParts.join(" OR ")})`);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

    const countRow = db
      .prepare(`SELECT COUNT(*) AS total FROM providers p ${whereSql}`)
      .get(...params) as { total: number };

    const joinedDateExpr = cols.has("joined_date")
      ? `COALESCE(NULLIF(p.joined_date, ''), ${cols.has("created_at") ? "date(p.created_at)" : "NULL"}) AS joined_date`
      : `${cols.has("created_at") ? "date(p.created_at)" : "NULL"} AS joined_date`;

    const selectSql = `
      SELECT
        p.id,
        p.company_name,
        ${col("contact_name")},
        ${col("email")},
        ${col("phone")},
        ${col("address")},
        ${col("provider_type")},
        ${col("status", "'ACTIVE'")},
        ${joinedDateExpr}
      FROM providers p
      ${whereSql}
      ORDER BY LOWER(COALESCE(p.company_name, '')), p.id ASC
      ${opts.limit !== undefined ? "LIMIT ? OFFSET ?" : ""}
    `;

    const queryParams =
      opts.limit !== undefined ? [...params, opts.limit, opts.offset ?? 0] : params;
    const rows = db.prepare(selectSql).all(...queryParams) as any[];

    const formatted = rows.map((r) => ({
      id: r.id,
      company_name: r.company_name ?? "",
      contact_name: r.contact_name || null,
      email: r.email || null,
      phone: r.phone || null,
      address: r.address || null,
      provider_type: r.provider_type || null,
      status: r.status || "ACTIVE",
      joined_date: r.joined_date || null,
    }));

    return { total: Number(countRow?.total ?? formatted.length), data: formatted };
  };

  const querySanitizedSuppliers = (opts: {
    id?: number;
    status?: string;
    supplierType?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }) => {
    const cols = getTableCols("contractors");
    const col = (name: string, fallback = "NULL") =>
      cols.has(name) ? `s.${name}` : `${fallback} AS ${name}`;

    const whereClauses: string[] = [];
    const params: any[] = [];

    if (opts.id !== undefined) {
      whereClauses.push("s.id = ?");
      params.push(opts.id);
    }

    if (opts.status && opts.status.toUpperCase() !== "ALL" && cols.has("status")) {
      whereClauses.push("UPPER(COALESCE(s.status, 'ACTIVE')) = ?");
      params.push(opts.status.toUpperCase());
    }

    if (opts.supplierType && cols.has("contractor_type")) {
      whereClauses.push(
        "REPLACE(REPLACE(LOWER(COALESCE(s.contractor_type, '')), '_', ' '), '-', ' ') = REPLACE(REPLACE(LOWER(?), '_', ' '), '-', ' ')",
      );
      params.push(opts.supplierType.trim());
    }

    if (opts.search && opts.search.trim()) {
      const pattern = `%${opts.search.trim().toLowerCase()}%`;
      const searchParts = ["LOWER(COALESCE(s.company_name, '')) LIKE ?"];
      params.push(pattern);
      if (cols.has("contact_name")) {
        searchParts.push("LOWER(COALESCE(s.contact_name, '')) LIKE ?");
        params.push(pattern);
      }
      if (cols.has("email")) {
        searchParts.push("LOWER(COALESCE(s.email, '')) LIKE ?");
        params.push(pattern);
      }
      if (cols.has("phone")) {
        searchParts.push("LOWER(COALESCE(s.phone, '')) LIKE ?");
        params.push(pattern);
      }
      if (cols.has("address")) {
        searchParts.push("LOWER(COALESCE(s.address, '')) LIKE ?");
        params.push(pattern);
      }
      if (cols.has("abn")) {
        searchParts.push("LOWER(COALESCE(s.abn, '')) LIKE ?");
        params.push(pattern);
      }
      whereClauses.push(`(${searchParts.join(" OR ")})`);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

    const countRow = db
      .prepare(`SELECT COUNT(*) AS total FROM contractors s ${whereSql}`)
      .get(...params) as { total: number };

    const joinedDateExpr = cols.has("joined_date")
      ? `COALESCE(NULLIF(s.joined_date, ''), ${cols.has("created_at") ? "date(s.created_at)" : "NULL"}) AS joined_date`
      : `${cols.has("created_at") ? "date(s.created_at)" : "NULL"} AS joined_date`;

    const selectSql = `
      SELECT
        s.id,
        s.company_name,
        ${col("contact_name")},
        ${col("email")},
        ${col("phone")},
        ${col("address")},
        ${col("contractor_type")},
        ${col("abn")},
        ${col("status", "'ACTIVE'")},
        ${joinedDateExpr}
      FROM contractors s
      ${whereSql}
      ORDER BY LOWER(COALESCE(s.company_name, '')), s.id ASC
      ${opts.limit !== undefined ? "LIMIT ? OFFSET ?" : ""}
    `;

    const queryParams =
      opts.limit !== undefined ? [...params, opts.limit, opts.offset ?? 0] : params;
    const rows = db.prepare(selectSql).all(...queryParams) as any[];

    const formatted = rows.map((r) => ({
      id: r.id,
      company_name: r.company_name ?? "",
      contact_name: r.contact_name || null,
      email: r.email || null,
      phone: r.phone || null,
      address: r.address || null,
      supplier_type: r.contractor_type || null,
      abn: r.abn || null,
      status: r.status || "ACTIVE",
      joined_date: r.joined_date || null,
    }));

    return { total: Number(countRow?.total ?? formatted.length), data: formatted };
  };

  // Dedicated rate limiter for external /api/v1/* routes
  const externalApiRateLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: "Rate limit exceeded. Maximum 120 requests per minute.",
    },
  });

  // Explicit CORS preflight handler for /api/v1/* (never wildcard *)
  app.options("/api/v1/*", (req: Request, res: Response) => {
    const origin = req.headers.origin;
    if (!origin) {
      return res.sendStatus(204);
    }

    if (isSameOriginRequest(req, origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Authorization, X-API-Key, Content-Type");
      res.setHeader("Access-Control-Max-Age", "600");
      return res.sendStatus(204);
    }

    const activeRows = db
      .prepare(
        `SELECT allowed_origins_json, expires_at FROM api_keys WHERE is_active = 1`,
      )
      .all() as Array<{ allowed_origins_json: string; expires_at: string | null }>;

    const nowMs = Date.now();
    let originAllowed = false;
    for (const row of activeRows) {
      if (row.expires_at) {
        const expMs = Date.parse(row.expires_at);
        if (!Number.isNaN(expMs) && expMs < nowMs) continue;
      }
      const allowed = parseJsonStringArray(row.allowed_origins_json);
      if (allowed.some((o) => o.toLowerCase() === origin.toLowerCase())) {
        originAllowed = true;
        break;
      }
    }

    if (!originAllowed) {
      return res.status(403).json({
        error: "Origin not permitted. Add this domain to your API key's Allowed Origins in Settings > External API, or call the API from your backend server.",
      });
    }

    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Authorization, X-API-Key, Content-Type");
    res.setHeader("Access-Control-Max-Age", "600");
    return res.sendStatus(204);
  });

  const authenticateExternalApiKey = (requiredScope?: ApiScope) => {
    return (req: any, res: Response, next: NextFunction) => {
      try {
        const rawKey = extractApiKeyFromRequest(req);
        if (!rawKey) {
          return res.status(401).json({
            error: "Missing API key. Send 'Authorization: Bearer <API_KEY>' or 'X-API-Key: <API_KEY>'.",
          });
        }

        const incomingHash = hashApiKey(rawKey);
        const keyRow = db
          .prepare(
            `SELECT id, name, key_prefix, key_hash, scopes_json, allowed_origins_json, is_active, expires_at
             FROM api_keys
             WHERE key_hash = ?
             LIMIT 1`,
          )
          .get(incomingHash) as any;

        if (!keyRow || !safeCompareHexHash(incomingHash, keyRow.key_hash)) {
          return res.status(401).json({ error: "Invalid API key." });
        }

        if (Number(keyRow.is_active) !== 1) {
          return res.status(403).json({ error: "API key is currently disabled." });
        }

        if (keyRow.expires_at) {
          const expMs = Date.parse(keyRow.expires_at);
          if (!Number.isNaN(expMs) && expMs < Date.now()) {
            return res.status(403).json({ error: "API key has expired." });
          }
        }

        // Enforce per-key CORS allowlist when called from a cross-origin browser
        const origin = req.headers.origin;
        if (origin) {
          if (isSameOriginRequest(req, origin)) {
            res.setHeader("Access-Control-Allow-Origin", origin);
            res.setHeader("Vary", "Origin");
          } else {
            const allowedOrigins = parseJsonStringArray(keyRow.allowed_origins_json);
            const matched = allowedOrigins.some(
              (o) => o.toLowerCase() === origin.toLowerCase(),
            );
            if (!matched) {
              return res.status(403).json({
                error: "Browser origin is not in this API key's Allowed Origins list.",
              });
            }
            res.setHeader("Access-Control-Allow-Origin", origin);
            res.setHeader("Vary", "Origin");
          }
        }

        const scopes = sanitizeScopes(keyRow.scopes_json);
        if (requiredScope && !scopes.includes(requiredScope)) {
          return res.status(403).json({
            error: `API key does not have the required scope '${requiredScope}'.`,
          });
        }

        // Update usage metadata
        try {
          db.prepare(
            `UPDATE api_keys
             SET last_used_at = ?, request_count = COALESCE(request_count, 0) + 1
             WHERE id = ?`,
          ).run(new Date().toISOString(), keyRow.id);
        } catch {}

        res.setHeader("Cache-Control", "no-store");
        req.apiKey = {
          id: keyRow.id,
          name: keyRow.name,
          prefix: keyRow.key_prefix,
          scopes,
        };
        next();
      } catch (err: any) {
        logger.error("External API auth error", { error: err?.message || String(err) });
        return res.status(500).json({ error: "Internal Server Error" });
      }
    };
  };

  // =========================================================================
  // EXTERNAL REST API ROUTES (/api/v1/*)
  // =========================================================================
  app.use("/api/v1", externalApiRateLimiter);

  app.get("/api/v1/health", authenticateExternalApiKey(), (req: any, res: Response) => {
    res.json({
      status: "ok",
      version: "v1",
      key_name: req.apiKey.name,
      key_prefix: req.apiKey.prefix,
      scopes: req.apiKey.scopes,
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/v1/schema", authenticateExternalApiKey(), (req: any, res: Response) => {
    const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0].trim();
    const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
    const baseUrl = host ? `${proto}://${host}` : "";
    res.json(buildApiSpec(baseUrl));
  });

  app.get(
    "/api/v1/clients",
    authenticateExternalApiKey("clients:read"),
    (req: Request, res: Response) => {
      try {
        const { limit, offset } = parsePagination(req);
        const result = querySanitizedClients({
          status: req.query.status ? String(req.query.status) : undefined,
          fundingType: req.query.funding_type ? String(req.query.funding_type) : undefined,
          careCoordinatorId: req.query.care_coordinator_id
            ? String(req.query.care_coordinator_id)
            : undefined,
          search: req.query.search ? String(req.query.search) : undefined,
          limit,
          offset,
        });

        res.json({
          data: result.data,
          meta: {
            total: result.total,
            count: result.data.length,
            limit,
            offset,
            timestamp: new Date().toISOString(),
          },
        });
      } catch (err: any) {
        logger.error("External API GET /api/v1/clients failed", { error: err?.message || String(err) });
        res.status(500).json({ error: "Failed to retrieve clients" });
      }
    },
  );

  app.get(
    "/api/v1/clients/:id",
    authenticateExternalApiKey("clients:read"),
    (req: Request, res: Response) => {
      try {
        const id = Number.parseInt(req.params.id, 10);
        if (!Number.isFinite(id) || id <= 0) {
          return res.status(400).json({ error: "Invalid client ID" });
        }
        const result = querySanitizedClients({ id, limit: 1, offset: 0 });
        if (result.data.length === 0) {
          return res.status(404).json({ error: "Client not found" });
        }
        res.json({
          data: result.data[0],
          meta: { timestamp: new Date().toISOString() },
        });
      } catch (err: any) {
        logger.error("External API GET /api/v1/clients/:id failed", { error: err?.message || String(err) });
        res.status(500).json({ error: "Failed to retrieve client" });
      }
    },
  );

  app.get(
    "/api/v1/staff",
    authenticateExternalApiKey("staff:read"),
    (req: Request, res: Response) => {
      try {
        const { limit, offset } = parsePagination(req);
        const result = querySanitizedStaff({
          status: req.query.status ? String(req.query.status) : undefined,
          role: req.query.role ? String(req.query.role) : undefined,
          position: req.query.position ? String(req.query.position) : undefined,
          search: req.query.search ? String(req.query.search) : undefined,
          limit,
          offset,
        });

        res.json({
          data: result.data,
          meta: {
            total: result.total,
            count: result.data.length,
            limit,
            offset,
            timestamp: new Date().toISOString(),
          },
        });
      } catch (err: any) {
        logger.error("External API GET /api/v1/staff failed", { error: err?.message || String(err) });
        res.status(500).json({ error: "Failed to retrieve staff" });
      }
    },
  );

  app.get(
    "/api/v1/staff/:id",
    authenticateExternalApiKey("staff:read"),
    (req: Request, res: Response) => {
      try {
        const id = Number.parseInt(req.params.id, 10);
        if (!Number.isFinite(id) || id <= 0) {
          return res.status(400).json({ error: "Invalid staff ID" });
        }
        const result = querySanitizedStaff({ id, limit: 1, offset: 0 });
        if (result.data.length === 0) {
          return res.status(404).json({ error: "Staff member not found" });
        }
        res.json({
          data: result.data[0],
          meta: { timestamp: new Date().toISOString() },
        });
      } catch (err: any) {
        logger.error("External API GET /api/v1/staff/:id failed", { error: err?.message || String(err) });
        res.status(500).json({ error: "Failed to retrieve staff member" });
      }
    },
  );

  app.get(
    "/api/v1/providers",
    authenticateExternalApiKey("providers:read"),
    (req: Request, res: Response) => {
      try {
        const { limit, offset } = parsePagination(req);
        const result = querySanitizedProviders({
          status: req.query.status ? String(req.query.status) : undefined,
          providerType: req.query.provider_type ? String(req.query.provider_type) : undefined,
          search: req.query.search ? String(req.query.search) : undefined,
          limit,
          offset,
        });

        res.json({
          data: result.data,
          meta: {
            total: result.total,
            count: result.data.length,
            limit,
            offset,
            timestamp: new Date().toISOString(),
          },
        });
      } catch (err: any) {
        logger.error("External API GET /api/v1/providers failed", { error: err?.message || String(err) });
        res.status(500).json({ error: "Failed to retrieve providers" });
      }
    },
  );

  app.get(
    "/api/v1/providers/:id",
    authenticateExternalApiKey("providers:read"),
    (req: Request, res: Response) => {
      try {
        const id = Number.parseInt(req.params.id, 10);
        if (!Number.isFinite(id) || id <= 0) {
          return res.status(400).json({ error: "Invalid provider ID" });
        }
        const result = querySanitizedProviders({ id, limit: 1, offset: 0 });
        if (result.data.length === 0) {
          return res.status(404).json({ error: "Provider not found" });
        }
        res.json({
          data: result.data[0],
          meta: { timestamp: new Date().toISOString() },
        });
      } catch (err: any) {
        logger.error("External API GET /api/v1/providers/:id failed", { error: err?.message || String(err) });
        res.status(500).json({ error: "Failed to retrieve provider" });
      }
    },
  );

  app.get(
    "/api/v1/suppliers",
    authenticateExternalApiKey("suppliers:read"),
    (req: Request, res: Response) => {
      try {
        const { limit, offset } = parsePagination(req);
        const result = querySanitizedSuppliers({
          status: req.query.status ? String(req.query.status) : undefined,
          supplierType: req.query.supplier_type ? String(req.query.supplier_type) : undefined,
          search: req.query.search ? String(req.query.search) : undefined,
          limit,
          offset,
        });

        res.json({
          data: result.data,
          meta: {
            total: result.total,
            count: result.data.length,
            limit,
            offset,
            timestamp: new Date().toISOString(),
          },
        });
      } catch (err: any) {
        logger.error("External API GET /api/v1/suppliers failed", { error: err?.message || String(err) });
        res.status(500).json({ error: "Failed to retrieve suppliers" });
      }
    },
  );

  app.get(
    "/api/v1/suppliers/:id",
    authenticateExternalApiKey("suppliers:read"),
    (req: Request, res: Response) => {
      try {
        const id = Number.parseInt(req.params.id, 10);
        if (!Number.isFinite(id) || id <= 0) {
          return res.status(400).json({ error: "Invalid supplier ID" });
        }
        const result = querySanitizedSuppliers({ id, limit: 1, offset: 0 });
        if (result.data.length === 0) {
          return res.status(404).json({ error: "Supplier not found" });
        }
        res.json({
          data: result.data[0],
          meta: { timestamp: new Date().toISOString() },
        });
      } catch (err: any) {
        logger.error("External API GET /api/v1/suppliers/:id failed", { error: err?.message || String(err) });
        res.status(500).json({ error: "Failed to retrieve supplier" });
      }
    },
  );

  // =========================================================================
  // ADMIN SETTINGS MANAGEMENT ROUTES (/api/settings/api-keys*)
  // =========================================================================

  app.get(
    "/api/settings/api-keys",
    authenticateToken,
    requireAdmin,
    (_req: any, res: Response) => {
      try {
        const rows = db
          .prepare(
            `SELECT
               k.id,
               k.name,
               k.description,
               k.key_prefix,
               k.encrypted_key,
               k.scopes_json,
               k.allowed_origins_json,
               k.is_active,
               k.expires_at,
               k.last_used_at,
               k.request_count,
               k.created_by,
               k.created_at,
               NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS created_by_name
             FROM api_keys k
             LEFT JOIN users u ON k.created_by = u.id
             ORDER BY k.created_at DESC, k.id DESC`,
          )
          .all() as any[];

        const keys = rows.map((r) => ({
          id: r.id,
          name: r.name,
          description: r.description || "",
          keyPrefix: r.key_prefix,
          canCopy: Boolean(r.encrypted_key && decryptApiKey(r.encrypted_key, vaultKey32)),
          scopes: sanitizeScopes(r.scopes_json),
          allowedOrigins: parseJsonStringArray(r.allowed_origins_json),
          isActive: Number(r.is_active) === 1,
          expiresAt: r.expires_at || null,
          lastUsedAt: r.last_used_at || null,
          requestCount: Number(r.request_count || 0),
          createdBy: r.created_by || null,
          createdByName: r.created_by_name || null,
          createdAt: r.created_at,
        }));

        res.json({ keys });
      } catch (err: any) {
        logger.error("Failed to list API keys", { error: err?.message || String(err) });
        res.status(500).json({ error: "Failed to list API keys" });
      }
    },
  );

  app.get(
    "/api/settings/api-keys/:id/secret",
    authenticateToken,
    requireAdmin,
    (req: any, res: Response) => {
      try {
        const id = Number.parseInt(req.params.id, 10);
        if (!Number.isFinite(id) || id <= 0) {
          return res.status(400).json({ error: "Invalid key ID" });
        }
        const row = db
          .prepare("SELECT id, name, encrypted_key FROM api_keys WHERE id = ?")
          .get(id) as { id: number; name: string; encrypted_key?: string | null } | undefined;
        if (!row) {
          return res.status(404).json({ error: "API key not found" });
        }
        if (!row.encrypted_key) {
          return res.status(404).json({
            error:
              "This key was created before recoverable key storage was enabled. Click Regenerate once to enable 1-click copying.",
            legacyHashOnly: true,
          });
        }
        const rawKey = decryptApiKey(row.encrypted_key, vaultKey32);
        if (!rawKey) {
          return res.status(404).json({
            error: "Unable to decrypt key secret. Click Regenerate to issue a new copyable key.",
            legacyHashOnly: true,
          });
        }
        res.setHeader("Cache-Control", "no-store");
        res.json({ id: row.id, apiKey: rawKey });
      } catch (err: any) {
        logger.error("Failed to reveal API key secret", { error: err?.message || String(err) });
        res.status(500).json({ error: "Failed to retrieve API key" });
      }
    },
  );

  app.post(
    "/api/settings/api-keys/:id/regenerate",
    authenticateToken,
    requireAdmin,
    (req: any, res: Response) => {
      try {
        const id = Number.parseInt(req.params.id, 10);
        if (!Number.isFinite(id) || id <= 0) {
          return res.status(400).json({ error: "Invalid key ID" });
        }
        const existing = db
          .prepare("SELECT * FROM api_keys WHERE id = ?")
          .get(id) as any;
        if (!existing) {
          return res.status(404).json({ error: "API key not found" });
        }

        const rawKey = `hith_live_${crypto.randomBytes(24).toString("hex")}`;
        const keyPrefix = rawKey.slice(0, 18);
        const keyHash = hashApiKey(rawKey);
        const encryptedKey = encryptApiKey(rawKey, vaultKey32);

        db.prepare(
          `UPDATE api_keys
           SET key_prefix = ?, key_hash = ?, encrypted_key = ?
           WHERE id = ?`,
        ).run(keyPrefix, keyHash, encryptedKey, id);

        logger.info("External API key regenerated", {
          keyId: id,
          name: existing.name,
          regeneratedBy: req.user?.id,
        });

        res.setHeader("Cache-Control", "no-store");
        res.json({
          apiKey: rawKey,
          key: {
            id,
            name: existing.name,
            description: existing.description || "",
            keyPrefix,
            canCopy: true,
            scopes: sanitizeScopes(existing.scopes_json),
            allowedOrigins: parseJsonStringArray(existing.allowed_origins_json),
            isActive: Number(existing.is_active) === 1,
            expiresAt: existing.expires_at || null,
            lastUsedAt: existing.last_used_at || null,
            requestCount: Number(existing.request_count || 0),
            createdBy: existing.created_by || null,
            createdAt: existing.created_at,
          },
        });
      } catch (err: any) {
        logger.error("Failed to regenerate API key", { error: err?.message || String(err) });
        res.status(500).json({ error: "Failed to regenerate API key" });
      }
    },
  );

  app.post(
    "/api/settings/api-keys",
    authenticateToken,
    requireAdmin,
    (req: any, res: Response) => {
      try {
        const name = String(req.body?.name || "").trim();
        const description = String(req.body?.description || "").trim().slice(0, 300);
        if (!name || name.length > 100) {
          return res.status(400).json({ error: "A key name (1-100 characters) is required." });
        }

        const scopes = sanitizeScopes(req.body?.scopes);
        if (scopes.length === 0) {
          return res.status(400).json({
            error: "Select at least one permission scope (clients:read, staff:read, providers:read, or suppliers:read).",
          });
        }

        const { origins, invalid } = sanitizeAllowedOrigins(req.body?.allowedOrigins);
        if (invalid.length > 0) {
          return res.status(400).json({
            error: `Invalid allowed origin(s): ${invalid.join(", ")}. Use full origins like https://app.example.com.`,
          });
        }

        let expiresAt: string | null = null;
        if (req.body?.expiresAt) {
          const rawExp = String(req.body.expiresAt).trim();
          const normalizedExp = /^\d{4}-\d{2}-\d{2}$/.test(rawExp)
            ? `${rawExp}T23:59:59.999Z`
            : rawExp;
          const parsedDate = new Date(normalizedExp);
          if (Number.isNaN(parsedDate.getTime())) {
            return res.status(400).json({ error: "Invalid expiration date." });
          }
          expiresAt = parsedDate.toISOString();
        }

        const rawKey = `hith_live_${crypto.randomBytes(24).toString("hex")}`;
        const keyPrefix = rawKey.slice(0, 18);
        const keyHash = hashApiKey(rawKey);
        const encryptedKey = encryptApiKey(rawKey, vaultKey32);
        const nowIso = new Date().toISOString();

        const info = db
          .prepare(
            `INSERT INTO api_keys (
               name, description, key_prefix, key_hash, encrypted_key, scopes_json, allowed_origins_json,
               is_active, expires_at, created_by, created_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
          )
          .run(
            name,
            description,
            keyPrefix,
            keyHash,
            encryptedKey,
            JSON.stringify(scopes),
            JSON.stringify(origins),
            expiresAt,
            req.user?.id || null,
            nowIso,
          );

        logger.info("External API key created", {
          keyId: info.lastInsertRowid,
          name,
          scopes,
          createdBy: req.user?.id,
        });

        res.setHeader("Cache-Control", "no-store");
        res.status(201).json({
          apiKey: rawKey,
          key: {
            id: Number(info.lastInsertRowid),
            name,
            description,
            keyPrefix,
            canCopy: true,
            scopes,
            allowedOrigins: origins,
            isActive: true,
            expiresAt,
            lastUsedAt: null,
            requestCount: 0,
            createdBy: req.user?.id || null,
            createdAt: nowIso,
          },
        });
      } catch (err: any) {
        logger.error("Failed to create API key", { error: err?.message || String(err) });
        res.status(500).json({ error: "Failed to create API key" });
      }
    },
  );

  app.patch(
    "/api/settings/api-keys/:id",
    authenticateToken,
    requireAdmin,
    (req: any, res: Response) => {
      try {
        const id = Number.parseInt(req.params.id, 10);
        if (!Number.isFinite(id) || id <= 0) {
          return res.status(400).json({ error: "Invalid key ID" });
        }

        const existing = db
          .prepare("SELECT * FROM api_keys WHERE id = ?")
          .get(id) as any;
        if (!existing) {
          return res.status(404).json({ error: "API key not found" });
        }

        const nextName =
          req.body?.name !== undefined
            ? String(req.body.name || "").trim()
            : existing.name;
        if (!nextName || nextName.length > 100) {
          return res.status(400).json({ error: "Key name must be 1-100 characters." });
        }

        const nextDesc =
          req.body?.description !== undefined
            ? String(req.body.description || "").trim().slice(0, 300)
            : existing.description || "";

        const nextIsActive =
          req.body?.isActive !== undefined
            ? req.body.isActive
              ? 1
              : 0
            : Number(existing.is_active);

        let nextScopes = sanitizeScopes(existing.scopes_json);
        if (req.body?.scopes !== undefined) {
          nextScopes = sanitizeScopes(req.body.scopes);
          if (nextScopes.length === 0) {
            return res.status(400).json({
              error: "At least one scope must remain enabled.",
            });
          }
        }

        let nextOrigins = parseJsonStringArray(existing.allowed_origins_json);
        if (req.body?.allowedOrigins !== undefined) {
          const { origins, invalid } = sanitizeAllowedOrigins(req.body.allowedOrigins);
          if (invalid.length > 0) {
            return res.status(400).json({
              error: `Invalid allowed origin(s): ${invalid.join(", ")}`,
            });
          }
          nextOrigins = origins;
        }

        let nextExpiresAt: string | null = existing.expires_at || null;
        if (req.body?.expiresAt !== undefined) {
          if (!req.body.expiresAt) {
            nextExpiresAt = null;
          } else {
            const rawExp = String(req.body.expiresAt).trim();
            const normalizedExp = /^\d{4}-\d{2}-\d{2}$/.test(rawExp)
              ? `${rawExp}T23:59:59.999Z`
              : rawExp;
            const parsedDate = new Date(normalizedExp);
            if (Number.isNaN(parsedDate.getTime())) {
              return res.status(400).json({ error: "Invalid expiration date." });
            }
            nextExpiresAt = parsedDate.toISOString();
          }
        }

        db.prepare(
          `UPDATE api_keys
           SET name = ?, description = ?, scopes_json = ?, allowed_origins_json = ?, is_active = ?, expires_at = ?
           WHERE id = ?`,
        ).run(
          nextName,
          nextDesc,
          JSON.stringify(nextScopes),
          JSON.stringify(nextOrigins),
          nextIsActive,
          nextExpiresAt,
          id,
        );

        logger.info("External API key updated", {
          keyId: id,
          isActive: nextIsActive === 1,
          updatedBy: req.user?.id,
        });

        res.json({
          success: true,
          key: {
            id,
            name: nextName,
            description: nextDesc,
            keyPrefix: existing.key_prefix,
            scopes: nextScopes,
            allowedOrigins: nextOrigins,
            isActive: nextIsActive === 1,
            expiresAt: nextExpiresAt,
            lastUsedAt: existing.last_used_at || null,
            requestCount: Number(existing.request_count || 0),
            createdAt: existing.created_at,
          },
        });
      } catch (err: any) {
        logger.error("Failed to update API key", { error: err?.message || String(err) });
        res.status(500).json({ error: "Failed to update API key" });
      }
    },
  );

  app.delete(
    "/api/settings/api-keys/:id",
    authenticateToken,
    requireAdmin,
    (req: any, res: Response) => {
      try {
        const id = Number.parseInt(req.params.id, 10);
        if (!Number.isFinite(id) || id <= 0) {
          return res.status(400).json({ error: "Invalid key ID" });
        }
        const del = db.prepare("DELETE FROM api_keys WHERE id = ?").run(id);
        if (del.changes === 0) {
          return res.status(404).json({ error: "API key not found" });
        }
        logger.info("External API key deleted", { keyId: id, deletedBy: req.user?.id });
        res.json({ success: true });
      } catch (err: any) {
        logger.error("Failed to delete API key", { error: err?.message || String(err) });
        res.status(500).json({ error: "Failed to delete API key" });
      }
    },
  );

  app.get(
    "/api/settings/api-keys/spec",
    authenticateToken,
    requireAdmin,
    (req: any, res: Response) => {
      try {
        const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0].trim();
        const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
        const baseUrl = host ? `${proto}://${host}` : "";

        const allClients = querySanitizedClients({ limit: 1, offset: 0 });
        const activeClients = querySanitizedClients({ status: "ACTIVE", limit: 1, offset: 0 });
        const allStaff = querySanitizedStaff({ limit: 1, offset: 0 });
        const activeStaff = querySanitizedStaff({ status: "ACTIVE", limit: 1, offset: 0 });
        const allProviders = querySanitizedProviders({ limit: 1, offset: 0 });
        const activeProviders = querySanitizedProviders({ status: "ACTIVE", limit: 1, offset: 0 });
        const allSuppliers = querySanitizedSuppliers({ limit: 1, offset: 0 });
        const activeSuppliers = querySanitizedSuppliers({ status: "ACTIVE", limit: 1, offset: 0 });

        res.json({
          spec: buildApiSpec(baseUrl),
          stats: {
            clientsTotal: allClients.total,
            clientsActive: activeClients.total,
            staffTotal: allStaff.total,
            staffActive: activeStaff.total,
            providersTotal: allProviders.total,
            providersActive: activeProviders.total,
            suppliersTotal: allSuppliers.total,
            suppliersActive: activeSuppliers.total,
          },
          samples: {
            client: allClients.data[0] || null,
            staff: allStaff.data[0] || null,
            provider: allProviders.data[0] || null,
            supplier: allSuppliers.data[0] || null,
          },
        });
      } catch (err: any) {
        logger.error("Failed to build API spec", { error: err?.message || String(err) });
        res.status(500).json({ error: "Failed to load API specification" });
      }
    },
  );

  app.get(
    "/api/settings/api-keys/preview/:resource",
    authenticateToken,
    requireAdmin,
    (req: any, res: Response) => {
      try {
        const resource = String(req.params.resource || "").toLowerCase();
        const limit = Math.min(Math.max(Number.parseInt(String(req.query.limit ?? "3"), 10) || 3, 1), 10);
        const status = req.query.status ? String(req.query.status) : undefined;

        if (resource === "clients") {
          const result = querySanitizedClients({ status, limit, offset: 0 });
          return res.json({
            data: result.data,
            meta: {
              total: result.total,
              count: result.data.length,
              limit,
              offset: 0,
              timestamp: new Date().toISOString(),
            },
          });
        }
        if (resource === "staff") {
          const result = querySanitizedStaff({ status, limit, offset: 0 });
          return res.json({
            data: result.data,
            meta: {
              total: result.total,
              count: result.data.length,
              limit,
              offset: 0,
              timestamp: new Date().toISOString(),
            },
          });
        }
        if (resource === "providers") {
          const result = querySanitizedProviders({ status, limit, offset: 0 });
          return res.json({
            data: result.data,
            meta: {
              total: result.total,
              count: result.data.length,
              limit,
              offset: 0,
              timestamp: new Date().toISOString(),
            },
          });
        }
        if (resource === "suppliers") {
          const result = querySanitizedSuppliers({ status, limit, offset: 0 });
          return res.json({
            data: result.data,
            meta: {
              total: result.total,
              count: result.data.length,
              limit,
              offset: 0,
              timestamp: new Date().toISOString(),
            },
          });
        }
        return res
          .status(400)
          .json({ error: "Resource must be 'clients', 'staff', 'providers', or 'suppliers'." });
      } catch (err: any) {
        logger.error("Failed to preview external API resource", { error: err?.message || String(err) });
        res.status(500).json({ error: "Failed to preview resource" });
      }
    },
  );
}
