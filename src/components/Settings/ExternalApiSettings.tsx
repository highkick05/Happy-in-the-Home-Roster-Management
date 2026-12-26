import React, { useState, useEffect, useMemo } from 'react';
import {
  KeyRound,
  Plus,
  Copy,
  Check,
  Trash2,
  ShieldCheck,
  ShieldAlert,
  Globe,
  RefreshCw,
  Download,
  FileCode2,
  BookOpen,
  Users,
  UserCheck,
  Building2,
  Truck,
  Eye,
  EyeOff,
  Power,
  Terminal,
  AlertCircle,
  CheckCircle2,
  Lock,
  Sparkles,
  Play,
  X
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface ApiKeyItem {
  id: number;
  name: string;
  description: string;
  keyPrefix: string;
  canCopy?: boolean;
  scopes: string[];
  allowedOrigins: string[];
  isActive: boolean;
  expiresAt: string | null;
  lastUsedAt: string | null;
  requestCount: number;
  createdBy: number | null;
  createdByName?: string | null;
  createdAt: string;
}

interface FieldSpec {
  field: string;
  type: string;
  nullable: boolean;
  description: string;
}

interface EndpointSpec {
  method: string;
  path: string;
  full_url: string;
  required_scope: string;
  summary: string;
  query_params: Array<{ name: string; type: string; description: string }>;
}

interface ApiSpecPayload {
  spec: {
    version: string;
    name: string;
    base_url: string;
    authentication: {
      methods: Array<{ header: string; format: string }>;
      recommended_usage: string;
    };
    rate_limit: {
      max_requests: number;
      window_seconds: number;
      headers: string[];
    };
    scopes: Array<{ scope: string; description: string }>;
    endpoints: EndpointSpec[];
    response_envelope: {
      list: Record<string, any>;
      single: Record<string, any>;
    };
    resources: {
      clients: {
        fields: FieldSpec[];
        excluded_sensitive_fields: string[];
      };
      staff: {
        fields: FieldSpec[];
        excluded_sensitive_fields: string[];
      };
      providers: {
        fields: FieldSpec[];
        excluded_sensitive_fields: string[];
      };
      suppliers: {
        fields: FieldSpec[];
        excluded_sensitive_fields: string[];
      };
    };
  };
  stats: {
    clientsTotal: number;
    clientsActive: number;
    staffTotal: number;
    staffActive: number;
    providersTotal: number;
    providersActive: number;
    suppliersTotal: number;
    suppliersActive: number;
  };
  samples: {
    client: Record<string, any> | null;
    staff: Record<string, any> | null;
    provider: Record<string, any> | null;
    supplier: Record<string, any> | null;
  };
}

type ResourceKey = 'clients' | 'staff' | 'providers' | 'suppliers';

const RESOURCE_LABELS: Record<ResourceKey, string> = {
  clients: 'Clients',
  staff: 'Staff',
  providers: 'Providers',
  suppliers: 'Suppliers',
};

export default function ExternalApiSettings() {
  const { token } = useAuth();

  const [sectionTab, setSectionTab] = useState<'KEYS' | 'SCHEMA' | 'GUIDE'>('KEYS');
  const [keys, setKeys] = useState<ApiKeyItem[]>([]);
  const [specData, setSpecData] = useState<ApiSpecPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create key form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyDesc, setNewKeyDesc] = useState('');
  const [scopeClients, setScopeClients] = useState(true);
  const [scopeStaff, setScopeStaff] = useState(true);
  const [scopeProviders, setScopeProviders] = useState(true);
  const [scopeSuppliers, setScopeSuppliers] = useState(true);
  const [newAllowedOrigins, setNewAllowedOrigins] = useState('');
  const [newExpiresAt, setNewExpiresAt] = useState('');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Newly created raw key banner
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<{ apiKey: string; name: string } | null>(null);

  // Per-row in-memory revealed secrets & visibility state for instant 1-click Copy & Show/Hide
  const [revealedSecrets, setRevealedSecrets] = useState<Record<number, string>>({});
  const [visibleKeyIds, setVisibleKeyIds] = useState<Set<number>>(new Set());
  const [loadingSecretId, setLoadingSecretId] = useState<number | null>(null);

  // Delete / Regenerate confirmation state (no window.confirm)
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [confirmRegenId, setConfirmRegenId] = useState<number | null>(null);
  const [busyKeyId, setBusyKeyId] = useState<number | null>(null);

  // Edit origins modal/inline state
  const [editingKeyId, setEditingKeyId] = useState<number | null>(null);
  const [editOriginsText, setEditOriginsText] = useState('');
  const [editScopes, setEditScopes] = useState<string[]>([]);
  const [editError, setEditError] = useState<string | null>(null);

  // Data catalog & preview state
  const [schemaResourceTab, setSchemaResourceTab] = useState<ResourceKey>('clients');
  const [previewResource, setPreviewResource] = useState<ResourceKey | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewJson, setPreviewJson] = useState<string>('');

  // Code snippet tab & copy feedback
  const [codeLang, setCodeLang] = useState<'js' | 'curl' | 'python'>('js');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Live API key connection tester (in-memory only, never persisted)
  const [testApiKey, setTestApiKey] = useState('');
  const [testingKey, setTestingKey] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; status: number; body: any } | null>(null);

  const originUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const apiBaseUrl = useMemo(() => {
    if (originUrl) return `${originUrl}/api/v1`;
    return specData?.spec?.base_url || '/api/v1';
  }, [originUrl, specData]);

  const copyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2200);
    } catch {
      // Fallback
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2200);
    }
  };

  const fetchAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [keysRes, specRes] = await Promise.all([
        fetch('/api/settings/api-keys', { headers }),
        fetch('/api/settings/api-keys/spec', { headers }),
      ]);
      if (!keysRes.ok) {
        const d = await keysRes.json().catch(() => ({}));
        throw new Error(d.error || 'Failed to load API keys');
      }
      if (!specRes.ok) {
        const d = await specRes.json().catch(() => ({}));
        throw new Error(d.error || 'Failed to load API specification');
      }
      const keysJson = await keysRes.json();
      const specJson = await specRes.json();
      setKeys(Array.isArray(keysJson.keys) ? keysJson.keys : []);
      setSpecData(specJson);
    } catch (e: any) {
      setError(e?.message || 'Failed to load External API settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchAll();
    }
  }, [token]);

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const scopes: string[] = [];
    if (scopeClients) scopes.push('clients:read');
    if (scopeStaff) scopes.push('staff:read');
    if (scopeProviders) scopes.push('providers:read');
    if (scopeSuppliers) scopes.push('suppliers:read');
    if (!newKeyName.trim()) {
      setFormError('Please enter a name for this API key (e.g. "Intake Portal").');
      return;
    }
    if (scopes.length === 0) {
      setFormError('Please select at least one permission scope.');
      return;
    }
    setCreating(true);
    try {
      const res = await fetch('/api/settings/api-keys', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: newKeyName.trim(),
          description: newKeyDesc.trim(),
          scopes,
          allowedOrigins: newAllowedOrigins,
          expiresAt: newExpiresAt || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.error || 'Failed to create API key');
        return;
      }
      if (data.key?.id && data.apiKey) {
        setRevealedSecrets((prev) => ({ ...prev, [data.key.id]: data.apiKey }));
      }
      setNewlyCreatedKey({ apiKey: data.apiKey, name: data.key?.name || newKeyName.trim() });
      setNewKeyName('');
      setNewKeyDesc('');
      setScopeClients(true);
      setScopeStaff(true);
      setScopeProviders(true);
      setScopeSuppliers(true);
      setNewAllowedOrigins('');
      setNewExpiresAt('');
      setShowCreateForm(false);
      await fetchAll();
    } catch (err: any) {
      setFormError(err?.message || 'Network error creating API key');
    } finally {
      setCreating(false);
    }
  };

  const fetchKeySecret = async (keyId: number): Promise<string | null> => {
    if (revealedSecrets[keyId]) return revealedSecrets[keyId];
    setLoadingSecretId(keyId);
    try {
      const res = await fetch(`/api/settings/api-keys/${keyId}/secret`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.apiKey) {
        setError(data.error || 'Could not retrieve API key');
        return null;
      }
      setRevealedSecrets((prev) => ({ ...prev, [keyId]: data.apiKey }));
      return data.apiKey;
    } catch (err: any) {
      setError(err?.message || 'Network error retrieving API key');
      return null;
    } finally {
      setLoadingSecretId(null);
    }
  };

  const handleCopyExistingKey = async (keyId: number) => {
    setError(null);
    const raw = await fetchKeySecret(keyId);
    if (raw) {
      await copyText(raw, `row-copy-${keyId}`);
    }
  };

  const handleToggleRevealKey = async (keyId: number) => {
    setError(null);
    if (visibleKeyIds.has(keyId)) {
      setVisibleKeyIds((prev) => {
        const next = new Set(prev);
        next.delete(keyId);
        return next;
      });
      return;
    }
    const raw = await fetchKeySecret(keyId);
    if (raw) {
      setVisibleKeyIds((prev) => new Set(prev).add(keyId));
    }
  };

  const handleRegenerateAndCopyKey = async (keyId: number) => {
    setError(null);
    setBusyKeyId(keyId);
    try {
      const res = await fetch(`/api/settings/api-keys/${keyId}/regenerate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.apiKey) {
        setError(data.error || 'Failed to regenerate API key');
        return;
      }
      setRevealedSecrets((prev) => ({ ...prev, [keyId]: data.apiKey }));
      setVisibleKeyIds((prev) => new Set(prev).add(keyId));
      setConfirmRegenId(null);
      setKeys((prev) =>
        prev.map((k) =>
          k.id === keyId
            ? { ...k, keyPrefix: data.key?.keyPrefix || k.keyPrefix, canCopy: true }
            : k,
        ),
      );
      await copyText(data.apiKey, `row-copy-${keyId}`);
    } catch (err: any) {
      setError(err?.message || 'Network error regenerating API key');
    } finally {
      setBusyKeyId(null);
    }
  };

  const handleToggleKey = async (keyItem: ApiKeyItem) => {
    setBusyKeyId(keyItem.id);
    try {
      const res = await fetch(`/api/settings/api-keys/${keyItem.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isActive: !keyItem.isActive }),
      });
      if (res.ok) {
        setKeys((prev) =>
          prev.map((k) => (k.id === keyItem.id ? { ...k, isActive: !keyItem.isActive } : k)),
        );
      }
    } finally {
      setBusyKeyId(null);
    }
  };

  const handleSaveEditKey = async (keyId: number) => {
    setEditError(null);
    if (editScopes.length === 0) {
      setEditError('At least one scope must be selected.');
      return;
    }
    setBusyKeyId(keyId);
    try {
      const res = await fetch(`/api/settings/api-keys/${keyId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          scopes: editScopes,
          allowedOrigins: editOriginsText,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEditError(data.error || 'Failed to update API key');
        return;
      }
      setEditingKeyId(null);
      await fetchAll();
    } catch (err: any) {
      setEditError(err?.message || 'Failed to update API key');
    } finally {
      setBusyKeyId(null);
    }
  };

  const handleDeleteKey = async (keyId: number) => {
    setBusyKeyId(keyId);
    try {
      const res = await fetch(`/api/settings/api-keys/${keyId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setKeys((prev) => prev.filter((k) => k.id !== keyId));
        setConfirmDeleteId(null);
      }
    } finally {
      setBusyKeyId(null);
    }
  };

  const handlePreviewResource = async (resource: ResourceKey) => {
    setPreviewResource(resource);
    setPreviewLoading(true);
    setPreviewJson('');
    try {
      const res = await fetch(`/api/settings/api-keys/preview/${resource}?limit=3`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      setPreviewJson(JSON.stringify(data, null, 2));
    } catch (err: any) {
      setPreviewJson(JSON.stringify({ error: err?.message || 'Preview failed' }, null, 2));
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleTestKeyHealth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testApiKey.trim()) return;
    setTestingKey(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/v1/health', {
        headers: { Authorization: `Bearer ${testApiKey.trim()}` },
      });
      const body = await res.json().catch(() => ({}));
      setTestResult({ ok: res.ok, status: res.status, body });
    } catch (err: any) {
      setTestResult({ ok: false, status: 0, body: { error: err?.message || 'Network error' } });
    } finally {
      setTestingKey(false);
    }
  };

  // Generate complete handoff Markdown guide that can be pasted directly into another webapp or AI builder
  const integrationMarkdown = useMemo(() => {
    const clientFields = specData?.spec.resources.clients?.fields || [];
    const staffFields = specData?.spec.resources.staff?.fields || [];
    const providerFields = specData?.spec.resources.providers?.fields || [];
    const supplierFields = specData?.spec.resources.suppliers?.fields || [];
    const endpoints = specData?.spec.endpoints || [];

    const endpointLines = endpoints
      .map((ep) => {
        const paramsBlock =
          ep.query_params.length > 0
            ? `\n  - Query Parameters:\n${ep.query_params
                .map((p) => `    - \`${p.name}\` (${p.type}): ${p.description}`)
                .join('\n')}`
            : '';
        return `- **${ep.method} \`${apiBaseUrl.replace(/\/api\/v1$/, '')}${ep.path}\`** (Scope: \`${ep.required_scope}\`)\n  - ${ep.summary}${paramsBlock}`;
      })
      .join('\n');

    const toFieldRows = (fields: FieldSpec[]) =>
      fields
        .map((f) => `| \`${f.field}\` | \`${f.type}\` | ${f.nullable ? 'Yes' : 'No'} | ${f.description} |`)
        .join('\n');

    const clientFieldRows = toFieldRows(clientFields);
    const staffFieldRows = toFieldRows(staffFields);
    const providerFieldRows = toFieldRows(providerFields);
    const supplierFieldRows = toFieldRows(supplierFields);

    return `# Happy in the Home — External Directory REST API (v1)

Use this specification to connect an external webapp to read **Clients**, **Staff**, **Providers**, and **Suppliers** directory details.

## Base URL
\`${apiBaseUrl}\`

## Authentication
Send your API key on every request using **either** header:
- \`Authorization: Bearer <YOUR_API_KEY>\`
- \`X-API-Key: <YOUR_API_KEY>\`

> **Security Note:** Store the API key in your connecting webapp's backend environment variables (e.g. \`HITH_API_KEY\`) and fetch from your server rather than exposing the key in browser JavaScript. If browser cross-origin access is required, the exact origin (e.g. \`https://otherapp.example.com\`) must be added to the API key's **Allowed Origins** list.

## Rate Limit
- **120 requests per minute** per IP/client (\`RateLimit-Limit\`, \`RateLimit-Remaining\`, \`RateLimit-Reset\` headers included).

## Available Endpoints
${endpointLines}

## Standard Response Format
List endpoints return:
\`\`\`json
{
  "data": [ ... ],
  "meta": {
    "total": 42,
    "count": 42,
    "limit": 100,
    "offset": 0,
    "timestamp": "2026-01-01T00:00:00.000Z"
  }
}
\`\`\`

Single-record endpoints (\`/clients/:id\`, \`/staff/:id\`, \`/providers/:id\`, \`/suppliers/:id\`) return:
\`\`\`json
{
  "data": { ... },
  "meta": { "timestamp": "2026-01-01T00:00:00.000Z" }
}
\`\`\`

## Client Fields (\`GET /api/v1/clients\`)
| Field | Type | Nullable | Description |
| --- | --- | --- | --- |
${clientFieldRows}

## Staff Fields (\`GET /api/v1/staff\`)
| Field | Type | Nullable | Description |
| --- | --- | --- | --- |
${staffFieldRows}

## Provider Fields (\`GET /api/v1/providers\`)
| Field | Type | Nullable | Description |
| --- | --- | --- | --- |
${providerFieldRows}

## Supplier Fields (\`GET /api/v1/suppliers\`)
| Field | Type | Nullable | Description |
| --- | --- | --- | --- |
${supplierFieldRows}

## Quick Example (Node.js / Fetch)
\`\`\`js
const headers = { Authorization: \`Bearer \${process.env.HITH_API_KEY}\` };
const [clientsRes, providersRes, suppliersRes] = await Promise.all([
  fetch('${apiBaseUrl}/clients?status=ACTIVE&limit=100', { headers }),
  fetch('${apiBaseUrl}/providers?status=ACTIVE&limit=100', { headers }),
  fetch('${apiBaseUrl}/suppliers?status=ACTIVE&limit=100', { headers }),
]);
const clients = (await clientsRes.json()).data;
const providers = (await providersRes.json()).data;
const suppliers = (await suppliersRes.json()).data;
console.log({ clients: clients.length, providers: providers.length, suppliers: suppliers.length });
\`\`\`
`;
  }, [apiBaseUrl, specData]);

  const handleDownloadJsonSpec = () => {
    if (!specData?.spec) return;
    const payload = {
      ...specData.spec,
      base_url: apiBaseUrl,
      endpoints: specData.spec.endpoints.map((ep) => ({
        ...ep,
        full_url: `${apiBaseUrl.replace(/\/api\/v1$/, '')}${ep.path}`,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'happy-in-the-home-api-v1-spec.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const codeSnippets = useMemo(
    () => ({
      js: `// Server-side Node.js / Next.js / Express example
const HITH_API_BASE = "${apiBaseUrl}";
const HEADERS = { Authorization: \`Bearer \${process.env.HITH_API_KEY}\` }; // Keep key server-side

// 1. Fetch active clients
const clientsRes = await fetch(\`\${HITH_API_BASE}/clients?status=ACTIVE&limit=100\`, { headers: HEADERS });
if (!clientsRes.ok) throw new Error(\`API error: \${clientsRes.status}\`);
const { data: clients, meta: clientsMeta } = await clientsRes.json();

// 2. Fetch active staff
const staffRes = await fetch(\`\${HITH_API_BASE}/staff?status=ACTIVE&limit=100\`, { headers: HEADERS });
const { data: staff } = await staffRes.json();

// 3. Fetch active providers & suppliers
const providersRes = await fetch(\`\${HITH_API_BASE}/providers?status=ACTIVE&limit=100\`, { headers: HEADERS });
const { data: providers } = await providersRes.json();

const suppliersRes = await fetch(\`\${HITH_API_BASE}/suppliers?status=ACTIVE&limit=100\`, { headers: HEADERS });
const { data: suppliers } = await suppliersRes.json();

console.log({
  clientsCount: clientsMeta.total,
  staffCount: staff.length,
  providersCount: providers.length,
  suppliersCount: suppliers.length,
});`,
      curl: `# Verify API key & scopes
curl -H "Authorization: Bearer YOUR_API_KEY" \\
  "${apiBaseUrl}/health"

# Fetch active clients
curl -H "Authorization: Bearer YOUR_API_KEY" \\
  "${apiBaseUrl}/clients?status=ACTIVE&limit=100"

# Fetch active staff
curl -H "X-API-Key: YOUR_API_KEY" \\
  "${apiBaseUrl}/staff?status=ACTIVE&limit=100"

# Fetch active providers
curl -H "Authorization: Bearer YOUR_API_KEY" \\
  "${apiBaseUrl}/providers?status=ACTIVE&limit=100"

# Fetch active suppliers
curl -H "Authorization: Bearer YOUR_API_KEY" \\
  "${apiBaseUrl}/suppliers?status=ACTIVE&limit=100"

# Fetch machine-readable schema
curl -H "Authorization: Bearer YOUR_API_KEY" \\
  "${apiBaseUrl}/schema"`,
      python: `import os
import requests

API_BASE = "${apiBaseUrl}"
HEADERS = {"Authorization": f"Bearer {os.environ['HITH_API_KEY']}"}

# Fetch active directory records
clients = requests.get(f"{API_BASE}/clients", params={"status": "ACTIVE", "limit": 100}, headers=HEADERS, timeout=15).json()["data"]
staff = requests.get(f"{API_BASE}/staff", params={"status": "ACTIVE", "limit": 100}, headers=HEADERS, timeout=15).json()["data"]
providers = requests.get(f"{API_BASE}/providers", params={"status": "ACTIVE", "limit": 100}, headers=HEADERS, timeout=15).json()["data"]
suppliers = requests.get(f"{API_BASE}/suppliers", params={"status": "ACTIVE", "limit": 100}, headers=HEADERS, timeout=15).json()["data"]

print(f"Clients: {len(clients)}, Staff: {len(staff)}, Providers: {len(providers)}, Suppliers: {len(suppliers)}")`,
    }),
    [apiBaseUrl],
  );

  const activeKeysCount = keys.filter((k) => k.isActive).length;

  return (
    <div className="p-5 max-w-6xl space-y-5">
      {/* Header + One-Click Handoff Actions */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 border-b border-border-subtle pb-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-brand-teal/15 text-brand-teal border border-brand-teal/25">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#E6EDF3]">External Directory REST API (v1)</h3>
              <p className="text-xs text-[#8B949E]">
                Manage read-only API keys, inspect every available Client, Staff, Provider &amp; Supplier field, and copy a ready-made integration guide for your other webapps.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] uppercase tracking-wider text-[#8B949E] font-medium">Base URL:</span>
            <code className="text-xs bg-brand-bg border border-border-subtle px-2.5 py-1 rounded-md text-brand-teal font-mono">
              {apiBaseUrl}
            </code>
            <button
              type="button"
              onClick={() => copyText(apiBaseUrl, 'base-url')}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-md bg-brand-bg border border-border-subtle text-[#8B949E] hover:text-[#E6EDF3] transition-colors"
            >
              {copiedId === 'base-url' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              {copiedId === 'base-url' ? 'Copied' : 'Copy URL'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => copyText(integrationMarkdown, 'copy-guide')}
            disabled={!specData}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-brand-teal text-slate-950 hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {copiedId === 'copy-guide' ? <Check className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
            {copiedId === 'copy-guide' ? 'Copied Guide!' : 'Copy Guide for Other Webapps'}
          </button>
          <button
            type="button"
            onClick={handleDownloadJsonSpec}
            disabled={!specData}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-brand-bg border border-border-subtle text-[#E6EDF3] hover:border-brand-teal/50 transition-colors disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-brand-teal" />
            Download JSON Spec
          </button>
          <button
            type="button"
            onClick={fetchAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs rounded-lg bg-brand-bg border border-border-subtle text-[#8B949E] hover:text-[#E6EDF3] transition-colors"
            title="Refresh"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Live Overview Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-brand-bg border border-border-subtle rounded-lg p-3">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#8B949E]">
            <span>Clients</span>
            <Users className="w-3.5 h-3.5 text-brand-teal" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-lg font-semibold text-[#E6EDF3]">{specData?.stats.clientsTotal ?? '—'}</span>
            <span className="text-[11px] text-emerald-400">
              {specData ? `${specData.stats.clientsActive} active` : ''}
            </span>
          </div>
          <p className="text-[11px] text-[#8B949E] mt-0.5">
            {specData?.spec.resources.clients?.fields.length || 22} safe fields
          </p>
        </div>

        <div className="bg-brand-bg border border-border-subtle rounded-lg p-3">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#8B949E]">
            <span>Staff</span>
            <UserCheck className="w-3.5 h-3.5 text-sky-400" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-lg font-semibold text-[#E6EDF3]">{specData?.stats.staffTotal ?? '—'}</span>
            <span className="text-[11px] text-emerald-400">
              {specData ? `${specData.stats.staffActive} active` : ''}
            </span>
          </div>
          <p className="text-[11px] text-[#8B949E] mt-0.5">
            {specData?.spec.resources.staff?.fields.length || 13} safe fields
          </p>
        </div>

        <div className="bg-brand-bg border border-border-subtle rounded-lg p-3">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#8B949E]">
            <span>Providers</span>
            <Building2 className="w-3.5 h-3.5 text-purple-400" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-lg font-semibold text-[#E6EDF3]">{specData?.stats.providersTotal ?? '—'}</span>
            <span className="text-[11px] text-emerald-400">
              {specData ? `${specData.stats.providersActive} active` : ''}
            </span>
          </div>
          <p className="text-[11px] text-[#8B949E] mt-0.5">
            {specData?.spec.resources.providers?.fields.length || 9} safe fields
          </p>
        </div>

        <div className="bg-brand-bg border border-border-subtle rounded-lg p-3">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#8B949E]">
            <span>Suppliers</span>
            <Truck className="w-3.5 h-3.5 text-orange-400" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-lg font-semibold text-[#E6EDF3]">{specData?.stats.suppliersTotal ?? '—'}</span>
            <span className="text-[11px] text-emerald-400">
              {specData ? `${specData.stats.suppliersActive} active` : ''}
            </span>
          </div>
          <p className="text-[11px] text-[#8B949E] mt-0.5">
            {specData?.spec.resources.suppliers?.fields.length || 10} safe fields
          </p>
        </div>

        <div className="bg-brand-bg border border-border-subtle rounded-lg p-3">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#8B949E]">
            <span>API Keys</span>
            <KeyRound className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-lg font-semibold text-[#E6EDF3]">{activeKeysCount}</span>
            <span className="text-[11px] text-[#8B949E]">active / {keys.length} total</span>
          </div>
          <p className="text-[11px] text-[#8B949E] mt-0.5">Encrypted • 1-click copyable</p>
        </div>

        <div className="bg-brand-bg border border-border-subtle rounded-lg p-3">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#8B949E]">
            <span>Access Mode</span>
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-lg font-semibold text-emerald-400">Read-Only</span>
          </div>
          <p className="text-[11px] text-[#8B949E] mt-0.5">120 req/min • Bank/TFN hidden</p>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Newly Created API Key Reveal Banner (shown once) */}
      {newlyCreatedKey && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/40 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-emerald-400">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="text-sm font-semibold">
                API Key Created for &ldquo;{newlyCreatedKey.name}&rdquo; — Copy It Now
              </span>
            </div>
            <button
              type="button"
              onClick={() => setNewlyCreatedKey(null)}
              className="text-[#8B949E] hover:text-[#E6EDF3]"
              title="Dismiss"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-[#E6EDF3]/90">
            Your new key is ready. You can also copy or reveal it anytime later using the <strong>copy</strong> and <strong>eye</strong> icons on its row below.
          </p>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <code className="flex-1 text-xs font-mono bg-brand-bg border border-emerald-500/30 rounded-lg px-3 py-2 text-emerald-300 break-all select-all">
              {newlyCreatedKey.apiKey}
            </code>
            <button
              type="button"
              onClick={() => copyText(newlyCreatedKey.apiKey, 'new-raw-key')}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors shrink-0"
            >
              {copiedId === 'new-raw-key' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedId === 'new-raw-key' ? 'Copied Key' : 'Copy API Key'}
            </button>
          </div>
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 bg-brand-bg p-1 rounded-lg border border-border-subtle w-fit">
        <button
          type="button"
          onClick={() => setSectionTab('KEYS')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 ${
            sectionTab === 'KEYS'
              ? 'bg-brand-navy text-brand-teal shadow-sm border border-border-subtle'
              : 'text-[#8B949E] hover:text-[#E6EDF3]'
          }`}
        >
          <KeyRound className="w-3.5 h-3.5" />
          API Keys ({keys.length})
        </button>
        <button
          type="button"
          onClick={() => setSectionTab('SCHEMA')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 ${
            sectionTab === 'SCHEMA'
              ? 'bg-brand-navy text-brand-teal shadow-sm border border-border-subtle'
              : 'text-[#8B949E] hover:text-[#E6EDF3]'
          }`}
        >
          <FileCode2 className="w-3.5 h-3.5" />
          What Info Exists &amp; Endpoints
        </button>
        <button
          type="button"
          onClick={() => setSectionTab('GUIDE')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 ${
            sectionTab === 'GUIDE'
              ? 'bg-brand-navy text-brand-teal shadow-sm border border-border-subtle'
              : 'text-[#8B949E] hover:text-[#E6EDF3]'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          How to Connect &amp; Code Examples
        </button>
      </div>

      {/* =====================================================================
          TAB 1: API KEYS MANAGEMENT
         ===================================================================== */}
      {sectionTab === 'KEYS' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-sm font-medium text-[#E6EDF3]">Connected App API Keys</h4>
              <p className="text-xs text-[#8B949E]">
                Create one key per external webapp so you can control permissions and revoke access individually.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowCreateForm((v) => !v);
                setFormError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-brand-teal text-slate-950 hover:opacity-90 transition-opacity"
            >
              <Plus className="w-3.5 h-3.5" />
              {showCreateForm ? 'Cancel' : 'Generate New API Key'}
            </button>
          </div>

          {showCreateForm && (
            <form
              onSubmit={handleCreateKey}
              className="bg-brand-bg border border-brand-teal/35 rounded-xl p-4 space-y-4"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#E6EDF3] mb-1">
                    App / Key Name <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    placeholder="e.g. Client Intake Webapp"
                    maxLength={100}
                    required
                    className="w-full px-3 py-2 text-xs rounded-lg bg-brand-navy border border-border-subtle text-[#E6EDF3] focus:outline-none focus:border-brand-teal"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#E6EDF3] mb-1">
                    Description (optional)
                  </label>
                  <input
                    type="text"
                    value={newKeyDesc}
                    onChange={(e) => setNewKeyDesc(e.target.value)}
                    placeholder="e.g. Syncs active client contacts & care coordinators"
                    maxLength={300}
                    className="w-full px-3 py-2 text-xs rounded-lg bg-brand-navy border border-border-subtle text-[#E6EDF3] focus:outline-none focus:border-brand-teal"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-[#E6EDF3]">
                    Permission Scopes (Read-Only)
                  </label>
                  <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-brand-navy border border-border-subtle cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scopeClients}
                      onChange={(e) => setScopeClients(e.target.checked)}
                      className="mt-0.5 rounded border-border-subtle text-brand-teal focus:ring-brand-teal"
                    />
                    <div>
                      <div className="text-xs font-mono font-medium text-[#E6EDF3]">clients:read</div>
                      <div className="text-[11px] text-[#8B949E]">
                        Read client directory details, funding info, provider &amp; care coordinator
                      </div>
                    </div>
                  </label>
                  <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-brand-navy border border-border-subtle cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scopeStaff}
                      onChange={(e) => setScopeStaff(e.target.checked)}
                      className="mt-0.5 rounded border-border-subtle text-brand-teal focus:ring-brand-teal"
                    />
                    <div>
                      <div className="text-xs font-mono font-medium text-[#E6EDF3]">staff:read</div>
                      <div className="text-[11px] text-[#8B949E]">
                        Read staff contact details, roles &amp; positions (excludes TFN/bank/super)
                      </div>
                    </div>
                  </label>
                  <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-brand-navy border border-border-subtle cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scopeProviders}
                      onChange={(e) => setScopeProviders(e.target.checked)}
                      className="mt-0.5 rounded border-border-subtle text-brand-teal focus:ring-brand-teal"
                    />
                    <div>
                      <div className="text-xs font-mono font-medium text-[#E6EDF3]">providers:read</div>
                      <div className="text-[11px] text-[#8B949E]">
                        Read provider / plan manager contacts &amp; type (excludes management fees)
                      </div>
                    </div>
                  </label>
                  <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-brand-navy border border-border-subtle cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scopeSuppliers}
                      onChange={(e) => setScopeSuppliers(e.target.checked)}
                      className="mt-0.5 rounded border-border-subtle text-brand-teal focus:ring-brand-teal"
                    />
                    <div>
                      <div className="text-xs font-mono font-medium text-[#E6EDF3]">suppliers:read</div>
                      <div className="text-[11px] text-[#8B949E]">
                        Read supplier contacts, trade type &amp; ABN (excludes bank details &amp; Xero IDs)
                      </div>
                    </div>
                  </label>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-[#E6EDF3] mb-1">
                      Allowed Browser Origins (optional — leave blank for server-to-server)
                    </label>
                    <textarea
                      rows={3}
                      value={newAllowedOrigins}
                      onChange={(e) => setNewAllowedOrigins(e.target.value)}
                      placeholder={'https://other-app.happyinthehome.org\nhttps://intake.example.com'}
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-brand-navy border border-border-subtle text-[#E6EDF3] focus:outline-none focus:border-brand-teal"
                    />
                    <p className="text-[11px] text-[#8B949E] mt-1">
                      Only needed if a webapp calls directly from browser JS. One URL per line. Wildcards (<code className="font-mono">*</code>) are blocked.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#E6EDF3] mb-1">
                      Expiration Date (optional)
                    </label>
                    <input
                      type="date"
                      value={newExpiresAt}
                      onChange={(e) => setNewExpiresAt(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg bg-brand-navy border border-border-subtle text-[#E6EDF3] focus:outline-none focus:border-brand-teal"
                    />
                  </div>
                </div>
              </div>

              {formError && (
                <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="px-3 py-1.5 text-xs rounded-lg bg-brand-navy border border-border-subtle text-[#8B949E] hover:text-[#E6EDF3]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-1.5 text-xs font-medium rounded-lg bg-brand-teal text-slate-950 hover:opacity-90 disabled:opacity-50"
                >
                  {creating ? 'Generating...' : 'Create API Key'}
                </button>
              </div>
            </form>
          )}

          {/* Keys List */}
          {loading ? (
            <div className="py-10 text-center text-xs text-[#8B949E]">Loading API keys...</div>
          ) : keys.length === 0 ? (
            <div className="bg-brand-bg border border-dashed border-border-subtle rounded-xl p-8 text-center space-y-2">
              <KeyRound className="w-8 h-8 text-[#8B949E] mx-auto opacity-60" />
              <div className="text-sm font-medium text-[#E6EDF3]">No External API Keys Yet</div>
              <p className="text-xs text-[#8B949E] max-w-md mx-auto">
                Click &ldquo;Generate New API Key&rdquo; to create a scoped read-only key for another webapp, then use &ldquo;Copy Guide for Other Webapps&rdquo; above to hand it the full API instructions.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {keys.map((k) => {
                const isExpired = k.expiresAt ? Date.parse(k.expiresAt) < Date.now() : false;
                const isEditing = editingKeyId === k.id;
                const isVisible = visibleKeyIds.has(k.id);
                const fullSecret = revealedSecrets[k.id];
                const isRowCopied = copiedId === `row-copy-${k.id}`;
                const canCopyKey = k.canCopy !== false;
                return (
                  <div
                    key={k.id}
                    className="bg-brand-bg border border-border-subtle rounded-xl p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#E6EDF3]">{k.name}</span>
                          <div className="inline-flex items-center rounded-md bg-brand-navy border border-border-subtle overflow-hidden">
                            <code className="text-[11px] font-mono px-2.5 py-1 text-[#E6EDF3] break-all select-all">
                              {isVisible && fullSecret ? fullSecret : `${k.keyPrefix}••••••••`}
                            </code>
                            {canCopyKey ? (
                              <>
                                <button
                                  type="button"
                                  disabled={loadingSecretId === k.id}
                                  onClick={() => handleCopyExistingKey(k.id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border-l border-border-subtle text-[#8B949E] hover:text-brand-teal hover:bg-brand-teal/10 transition-colors"
                                  title="Copy API Key"
                                >
                                  {isRowCopied ? (
                                    <>
                                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                                      <span className="text-emerald-400 font-medium">Copied</span>
                                    </>
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  disabled={loadingSecretId === k.id}
                                  onClick={() => handleToggleRevealKey(k.id)}
                                  className="inline-flex items-center px-2 py-1 text-[11px] border-l border-border-subtle text-[#8B949E] hover:text-[#E6EDF3] hover:bg-white/5 transition-colors"
                                  title={isVisible ? 'Hide API Key' : 'Show Full API Key'}
                                >
                                  {isVisible ? (
                                    <EyeOff className="w-3.5 h-3.5 text-brand-teal" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={busyKeyId === k.id}
                                onClick={() => handleRegenerateAndCopyKey(k.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border-l border-border-subtle bg-brand-teal/15 text-brand-teal hover:bg-brand-teal/25 transition-colors"
                                title="This key was created before 1-click copy was added. Click once to refresh and enable permanent copying."
                              >
                                <RefreshCw className={`w-3 h-3 ${busyKeyId === k.id ? 'animate-spin' : ''}`} />
                                <span>Refresh &amp; Copy Key</span>
                              </button>
                            )}
                          </div>
                          {isExpired ? (
                            <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-red-500/15 text-red-400 border border-red-500/30">
                              Expired
                            </span>
                          ) : k.isActive ? (
                            <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                              Active
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30">
                              Paused
                            </span>
                          )}
                        </div>
                        {k.description && (
                          <p className="text-xs text-[#8B949E]">{k.description}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {k.scopes.map((sc) => (
                            <span
                              key={sc}
                              className="text-[11px] font-mono px-2 py-0.5 rounded bg-brand-teal/10 text-brand-teal border border-brand-teal/25"
                            >
                              {sc}
                            </span>
                          ))}
                          {k.allowedOrigins.length > 0 ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-[#8B949E]">
                              <Globe className="w-3 h-3 text-sky-400" />
                              CORS: {k.allowedOrigins.join(', ')}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] text-[#8B949E]">
                              <Lock className="w-3 h-3" />
                              Server-to-server only
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <div className="text-right mr-2">
                          <div className="text-xs font-medium text-[#E6EDF3]">
                            {k.requestCount.toLocaleString()} reqs
                          </div>
                          <div className="text-[10px] text-[#8B949E]">
                            {k.lastUsedAt
                              ? `Last used ${new Date(k.lastUsedAt).toLocaleString()}`
                              : 'Never used'}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) {
                              setEditingKeyId(null);
                            } else {
                              setEditingKeyId(k.id);
                              setEditScopes([...k.scopes]);
                              setEditOriginsText(k.allowedOrigins.join('\n'));
                              setEditError(null);
                            }
                          }}
                          className="px-2.5 py-1.5 text-xs rounded-lg bg-brand-navy border border-border-subtle text-[#8B949E] hover:text-[#E6EDF3]"
                        >
                          {isEditing ? 'Close' : 'Edit'}
                        </button>

                        <button
                          type="button"
                          disabled={busyKeyId === k.id}
                          onClick={() => handleToggleKey(k)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border transition-colors ${
                            k.isActive
                              ? 'bg-amber-500/10 border-amber-500/30 text-amber-400 hover:bg-amber-500/20'
                              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                          {k.isActive ? 'Pause' : 'Enable'}
                        </button>

                        {confirmDeleteId === k.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={busyKeyId === k.id}
                              onClick={() => handleDeleteKey(k.id)}
                              className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-red-500 text-white hover:bg-red-600"
                            >
                              Confirm Revoke
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1.5 text-xs rounded-lg bg-brand-navy border border-border-subtle text-[#8B949E]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(k.id)}
                            className="p-1.5 rounded-lg bg-red-500/10 border border-red-500/25 text-red-400 hover:bg-red-500/20"
                            title="Revoke & Delete Key"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditing && (
                      <div className="pt-3 border-t border-border-subtle space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <div className="text-xs font-medium text-[#E6EDF3]">Scopes</div>
                            <div className="flex flex-wrap gap-3">
                              {(['clients:read', 'staff:read', 'providers:read', 'suppliers:read'] as const).map((sc) => (
                                <label key={sc} className="inline-flex items-center gap-1.5 text-xs text-[#E6EDF3] cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={editScopes.includes(sc)}
                                    onChange={(e) => {
                                      setEditScopes((prev) =>
                                        e.target.checked
                                          ? Array.from(new Set([...prev, sc]))
                                          : prev.filter((item) => item !== sc),
                                      );
                                    }}
                                  />
                                  <span className="font-mono">{sc}</span>
                                </label>
                              ))}
                            </div>
                          </div>
                          <div>
                            <div className="text-xs font-medium text-[#E6EDF3] mb-1">
                              Allowed Browser Origins (one per line)
                            </div>
                            <textarea
                              rows={2}
                              value={editOriginsText}
                              onChange={(e) => setEditOriginsText(e.target.value)}
                              placeholder="https://other-app.example.com"
                              className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-brand-navy border border-border-subtle text-[#E6EDF3]"
                            />
                          </div>
                        </div>
                        {editError && <p className="text-xs text-red-400">{editError}</p>}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            {confirmRegenId === k.id ? (
                              <div className="inline-flex items-center gap-1.5">
                                <span className="text-[11px] text-amber-400">Replace current key value?</span>
                                <button
                                  type="button"
                                  disabled={busyKeyId === k.id}
                                  onClick={() => handleRegenerateAndCopyKey(k.id)}
                                  className="px-2.5 py-1 text-xs font-medium rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400"
                                >
                                  Confirm &amp; Copy New Key
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRegenId(null)}
                                  className="px-2 py-1 text-xs rounded-lg bg-brand-navy border border-border-subtle text-[#8B949E]"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmRegenId(k.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg bg-brand-navy border border-border-subtle text-[#8B949E] hover:text-[#E6EDF3]"
                              >
                                <RefreshCw className="w-3 h-3" />
                                Rotate Key Value
                              </button>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingKeyId(null)}
                              className="px-3 py-1 text-xs rounded-lg bg-brand-navy border border-border-subtle text-[#8B949E]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={busyKeyId === k.id}
                              onClick={() => handleSaveEditKey(k.id)}
                              className="px-3 py-1 text-xs font-medium rounded-lg bg-brand-teal text-slate-950"
                            >
                              Save Changes
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          TAB 2: WHAT INFO EXISTS & ENDPOINTS CATALOG
         ===================================================================== */}
      {sectionTab === 'SCHEMA' && specData && (
        <div className="space-y-5">
          {/* Endpoints List */}
          <div className="space-y-2.5">
            <h4 className="text-sm font-semibold text-[#E6EDF3]">Available REST Endpoints</h4>
            <div className="grid grid-cols-1 gap-2.5">
              {specData.spec.endpoints.map((ep) => {
                const fullUrl = `${apiBaseUrl.replace(/\/api\/v1$/, '')}${ep.path}`;
                return (
                  <div
                    key={ep.path}
                    className="bg-brand-bg border border-border-subtle rounded-xl p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-mono">
                          {ep.method}
                        </span>
                        <code className="text-xs font-mono font-semibold text-[#E6EDF3]">
                          {ep.path}
                        </code>
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-brand-navy border border-border-subtle text-brand-teal">
                          {ep.required_scope}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(fullUrl, `ep-${ep.path}`)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded bg-brand-navy border border-border-subtle text-[#8B949E] hover:text-[#E6EDF3]"
                      >
                        {copiedId === `ep-${ep.path}` ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        {copiedId === `ep-${ep.path}` ? 'Copied' : 'Copy Full URL'}
                      </button>
                    </div>
                    <p className="text-xs text-[#8B949E]">{ep.summary}</p>
                    {ep.query_params.length > 0 && (
                      <div className="pt-1.5 border-t border-border-subtle/60">
                        <div className="text-[10px] uppercase tracking-wider text-[#8B949E] mb-1.5 font-semibold">
                          Query Parameters
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                          {ep.query_params.map((qp) => (
                            <div key={qp.name} className="text-xs flex items-baseline gap-1.5">
                              <code className="font-mono text-brand-teal shrink-0">?{qp.name}</code>
                              <span className="text-[10px] text-[#8B949E] shrink-0">({qp.type})</span>
                              <span className="text-[#8B949E]">— {qp.description}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Exact Data Fields Explorer */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-semibold text-[#E6EDF3]">Exact Fields Returned</h4>
                <div className="flex flex-wrap items-center gap-1 bg-brand-bg p-0.5 rounded-lg border border-border-subtle">
                  {(['clients', 'staff', 'providers', 'suppliers'] as const).map((resKey) => (
                    <button
                      key={resKey}
                      type="button"
                      onClick={() => setSchemaResourceTab(resKey)}
                      className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                        schemaResourceTab === resKey
                          ? 'bg-brand-navy text-brand-teal font-medium'
                          : 'text-[#8B949E] hover:text-[#E6EDF3]'
                      }`}
                    >
                      {RESOURCE_LABELS[resKey]} ({specData.spec.resources[resKey]?.fields.length ?? 0} fields)
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => handlePreviewResource(schemaResourceTab)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-brand-bg border border-brand-teal/40 text-brand-teal hover:bg-brand-teal/10 transition-colors"
              >
                <Eye className="w-3.5 h-3.5" />
                Preview Live {RESOURCE_LABELS[schemaResourceTab]} JSON
              </button>
            </div>

            <div className="bg-brand-bg border border-border-subtle rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-border-subtle bg-brand-navy/60 text-[11px] uppercase tracking-wider text-[#8B949E]">
                      <th className="py-2.5 px-3 font-medium">Field Name</th>
                      <th className="py-2.5 px-3 font-medium">Type</th>
                      <th className="py-2.5 px-3 font-medium">Nullable</th>
                      <th className="py-2.5 px-3 font-medium">Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle/60 text-xs">
                    {(specData.spec.resources[schemaResourceTab]?.fields || []).map((f) => (
                      <tr key={f.field} className="hover:bg-brand-navy/30">
                        <td className="py-2 px-3 font-mono font-medium text-brand-teal">{f.field}</td>
                        <td className="py-2 px-3 font-mono text-[#E6EDF3]">{f.type}</td>
                        <td className="py-2 px-3 text-[#8B949E]">{f.nullable ? 'Yes' : 'No'}</td>
                        <td className="py-2 px-3 text-[#8B949E]">{f.description}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Excluded Sensitive Fields Safeguard Box */}
            <div className="p-3.5 rounded-xl bg-brand-bg border border-border-subtle space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-400">
                <ShieldAlert className="w-4 h-4" />
                <span>
                  Automatically Excluded from {RESOURCE_LABELS[schemaResourceTab]} API Responses (Privacy Protection)
                </span>
              </div>
              <ul className="grid grid-cols-1 md:grid-cols-2 gap-1 text-xs text-[#8B949E] list-disc list-inside">
                {(specData.spec.resources[schemaResourceTab]?.excluded_sensitive_fields || []).map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            {/* Live JSON Preview Panel */}
            {previewResource && (
              <div className="bg-brand-bg border border-brand-teal/35 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#E6EDF3]">
                    <Terminal className="w-4 h-4 text-brand-teal" />
                    <span>
                      Live Response Preview: <code className="font-mono text-brand-teal">GET /api/v1/{previewResource}?limit=3</code>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {previewJson && (
                      <button
                        type="button"
                        onClick={() => copyText(previewJson, 'preview-json')}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded bg-brand-navy border border-border-subtle text-[#8B949E] hover:text-[#E6EDF3]"
                      >
                        {copiedId === 'preview-json' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        {copiedId === 'preview-json' ? 'Copied' : 'Copy JSON'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPreviewResource(null)}
                      className="text-[#8B949E] hover:text-[#E6EDF3]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {previewLoading ? (
                  <div className="py-6 text-center text-xs text-[#8B949E]">Fetching live sample...</div>
                ) : (
                  <pre className="text-[11px] font-mono bg-brand-navy border border-border-subtle rounded-lg p-3 overflow-x-auto max-h-80 text-[#E6EDF3]">
                    {previewJson}
                  </pre>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 3: HOW TO CONNECT, CODE EXAMPLES & LIVE KEY TESTER
         ===================================================================== */}
      {sectionTab === 'GUIDE' && (
        <div className="space-y-5">
          {/* Quick Steps */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="bg-brand-bg border border-border-subtle rounded-xl p-3.5 space-y-1">
              <div className="text-xs font-semibold text-brand-teal">1. Generate an API Key</div>
              <p className="text-xs text-[#8B949E]">
                In the <strong>API Keys</strong> tab, create a named key for your other webapp and choose which scopes to grant (Clients, Staff, Providers, and/or Suppliers).
              </p>
            </div>
            <div className="bg-brand-bg border border-border-subtle rounded-xl p-3.5 space-y-1">
              <div className="text-xs font-semibold text-brand-teal">2. Send Key in Header</div>
              <p className="text-xs text-[#8B949E]">
                Store the key in your other webapp&rsquo;s backend <code className="font-mono text-[#E6EDF3]">.env</code> and pass{' '}
                <code className="font-mono text-[#E6EDF3]">Authorization: Bearer &lt;KEY&gt;</code>.
              </p>
            </div>
            <div className="bg-brand-bg border border-border-subtle rounded-xl p-3.5 space-y-1">
              <div className="text-xs font-semibold text-brand-teal">3. Feed the Spec to Your App</div>
              <p className="text-xs text-[#8B949E]">
                Click <strong>Copy Guide for Other Webapps</strong> at the top — or have your app fetch{' '}
                <code className="font-mono text-[#E6EDF3]">GET /api/v1/schema</code> directly.
              </p>
            </div>
          </div>

          {/* Code Examples */}
          <div className="bg-brand-bg border border-border-subtle rounded-xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-border-subtle bg-brand-navy/50">
              <div className="flex items-center gap-1.5">
                {([
                  { id: 'js', label: 'JavaScript / Node' },
                  { id: 'curl', label: 'cURL' },
                  { id: 'python', label: 'Python' },
                ] as const).map((lang) => (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => setCodeLang(lang.id)}
                    className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                      codeLang === lang.id
                        ? 'bg-brand-bg text-brand-teal font-medium border border-border-subtle'
                        : 'text-[#8B949E] hover:text-[#E6EDF3]'
                    }`}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => copyText(codeSnippets[codeLang], `code-${codeLang}`)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md bg-brand-bg border border-border-subtle text-[#8B949E] hover:text-[#E6EDF3]"
              >
                {copiedId === `code-${codeLang}` ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedId === `code-${codeLang}` ? 'Copied' : 'Copy Snippet'}
              </button>
            </div>
            <pre className="p-4 text-xs font-mono text-[#E6EDF3] overflow-x-auto leading-relaxed">
              {codeSnippets[codeLang]}
            </pre>
          </div>

          {/* Copyable Full Integration Guide Preview */}
          <div className="bg-brand-bg border border-border-subtle rounded-xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-border-subtle bg-brand-navy/50">
              <div className="text-xs font-semibold text-[#E6EDF3]">
                Ready-to-Paste Integration Guide (Markdown)
              </div>
              <button
                type="button"
                onClick={() => copyText(integrationMarkdown, 'copy-md-box')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md bg-brand-teal text-slate-950"
              >
                {copiedId === 'copy-md-box' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedId === 'copy-md-box' ? 'Copied!' : 'Copy Full Guide'}
              </button>
            </div>
            <pre className="p-4 text-[11px] font-mono text-[#8B949E] overflow-x-auto max-h-72 leading-relaxed whitespace-pre-wrap">
              {integrationMarkdown}
            </pre>
          </div>

          {/* Live Key Verification Tool */}
          <form
            onSubmit={handleTestKeyHealth}
            className="bg-brand-bg border border-border-subtle rounded-xl p-4 space-y-3"
          >
            <div>
              <h4 className="text-xs font-semibold text-[#E6EDF3]">Test an API Key (`GET /api/v1/health`)</h4>
              <p className="text-[11px] text-[#8B949E]">
                Paste an API key below to confirm it authenticates properly. The key is not saved anywhere in your browser.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="password"
                value={testApiKey}
                onChange={(e) => setTestApiKey(e.target.value)}
                placeholder="hith_live_..."
                className="flex-1 px-3 py-2 text-xs font-mono rounded-lg bg-brand-navy border border-border-subtle text-[#E6EDF3] focus:outline-none focus:border-brand-teal"
              />
              <button
                type="submit"
                disabled={testingKey || !testApiKey.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-brand-teal text-slate-950 disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                {testingKey ? 'Testing...' : 'Test Connection'}
              </button>
            </div>
            {testResult && (
              <div
                className={`p-3 rounded-lg border text-xs font-mono overflow-x-auto ${
                  testResult.ok
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-red-500/10 border-red-500/30 text-red-300'
                }`}
              >
                <div className="font-sans font-semibold mb-1">
                  {testResult.ok ? `Connected (HTTP ${testResult.status})` : `Rejected (HTTP ${testResult.status})`}
                </div>
                <pre className="text-[11px]">{JSON.stringify(testResult.body, null, 2)}</pre>
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
