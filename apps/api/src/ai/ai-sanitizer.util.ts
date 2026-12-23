// Zero-Trust Reversible Pseudonymization for Cloud AI (Gemini).
// Replaces emails & IPs with deterministic per-request tokens so the LLM sees
// exact attack correlation without ever receiving real PII. Strips secrets outright.

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const IPV4_RE = /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g;
const SECRET_PATTERNS: RegExp[] = [
  /sk_live_[A-Za-z0-9_-]{8,}/g,
  /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi,
  /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,
];
const SENSITIVE_KEY_RE = /^(password|pass|secret|token|authorization|cookie|set-cookie|apikey|api_key|mfaSecret|mfasecret|privatekey)$/i;

export function isPrivateIp(ip: string): boolean {
  if (!ip) return true;
  if (ip === '127.0.0.1' || ip === '::1' || ip === 'localhost') return true;
  if (ip.startsWith('10.') || ip.startsWith('192.168.')) return true;
  const m = ip.match(/^172\.(\d+)\./);
  if (m) {
    const second = Number(m[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

export class AiTokenMap {
  private readonly forward = new Map<string, string>();
  private readonly reverse = new Map<string, string>();
  private actorSeq = 0;
  private extIpSeq = 0;
  private intIpSeq = 0;
  public redactedSecrets = 0;

  get stats() {
    return {
      actorsTokenized: this.actorSeq,
      ipsTokenized: this.extIpSeq + this.intIpSeq,
      secretsStripped: this.redactedSecrets,
    };
  }

  private mapEmail(email: string): string {
    const key = email.toLowerCase();
    const existing = this.forward.get(key);
    if (existing) return existing;
    this.actorSeq += 1;
    const token = `ACTOR_${String(this.actorSeq).padStart(2, '0')}`;
    this.forward.set(key, token);
    this.reverse.set(token, email);
    return token;
  }

  private mapIp(ip: string): string {
    const existing = this.forward.get(ip);
    if (existing) return existing;
    const priv = isPrivateIp(ip);
    const token = priv
      ? `INT_IP_${String(++this.intIpSeq).padStart(2, '0')}`
      : `EXT_IP_${String(++this.extIpSeq).padStart(2, '0')}`;
    this.forward.set(ip, token);
    this.reverse.set(token, ip);
    return token;
  }

  sanitizeString(input: string): string {
    let out = input;
    for (const re of SECRET_PATTERNS) {
      out = out.replace(re, () => {
        this.redactedSecrets += 1;
        return '[REDACTED_SECRET]';
      });
    }
    out = out.replace(EMAIL_RE, (email) => this.mapEmail(email));
    out = out.replace(IPV4_RE, (ip) => this.mapIp(ip));
    return out;
  }

  sanitize<T>(value: T): T {
    if (value == null) return value;
    if (typeof value === 'string') return this.sanitizeString(value) as T;
    if (Array.isArray(value)) return value.map((v) => this.sanitize(v)) as T;
    if (typeof value === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (SENSITIVE_KEY_RE.test(k)) {
          this.redactedSecrets += 1;
          out[k] = '[REDACTED_SECRET]';
        } else {
          out[k] = this.sanitize(v);
        }
      }
      return out as T;
    }
    return value;
  }

  rehydrateString(input: string): string {
    let out = input;
    // Replace longest tokens first so ACTOR_10 doesn't clash with ACTOR_1
    const entries = Array.from(this.reverse.entries()).sort((a, b) => b[0].length - a[0].length);
    for (const [token, real] of entries) {
      out = out.split(token).join(real);
    }
    return out;
  }

  rehydrate<T>(value: T): T {
    if (value == null) return value;
    if (typeof value === 'string') return this.rehydrateString(value) as T;
    if (Array.isArray(value)) return value.map((v) => this.rehydrate(v)) as T;
    if (typeof value === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        out[k] = this.rehydrate(v);
      }
      return out as T;
    }
    return value;
  }
}
