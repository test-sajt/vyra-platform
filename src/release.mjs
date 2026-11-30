// Production release switches require explicit operator opt-in.
export const registrationAllowed = (env = process.env) => env.NODE_ENV !== 'production' || env.VYRA_PUBLIC_SIGNUP === 'true';
export const callsAllowed = (env = process.env) => env.NODE_ENV === 'production' ? env.VYRA_CALLS_ENABLED === 'true' : env.VYRA_CALLS_ENABLED !== 'false';
function httpsOrigin(value) {
    try { const u = new URL(value); return u.protocol === 'https:' && u.origin === value; } catch { return false; }
}
export function releaseConfiguration(env = process.env) {
    const errors = [], warnings = [];
    if (env.NODE_ENV !== 'production') errors.push('Set NODE_ENV=production for hosted release checks.');
    if (!httpsOrigin(env.APP_ORIGIN)) errors.push('APP_ORIGIN must be an exact HTTPS origin without a trailing slash or path.');
    if (!httpsOrigin(env.SUPABASE_URL)) errors.push('SUPABASE_URL must be an exact HTTPS origin.');
    if (!env.SUPABASE_PUBLISHABLE_KEY?.trim()) errors.push('SUPABASE_PUBLISHABLE_KEY is required.');
    if (!env.SUPABASE_SERVICE_ROLE_KEY?.trim()) errors.push('SUPABASE_SERVICE_ROLE_KEY is required for hosted account deletion.');
    try { const u = new URL(env.DATABASE_URL); if (!['postgres:', 'postgresql:'].includes(u.protocol) || !u.hostname || !u.username || u.pathname.length < 2) throw Error(); } catch { errors.push('DATABASE_URL must be a PostgreSQL connection URL.'); }
    warnings.push('Verify database TLS certificate and hostname validation in staging.');
    if (env.HOST && env.HOST !== '0.0.0.0') warnings.push('Verify HOST is 0.0.0.0 on Render.');
    if (env.PORT && (!/^\d+$/.test(env.PORT) || Number(env.PORT)<1 || Number(env.PORT)>65535)) errors.push('PORT must be valid.');
    if (registrationAllowed(env)) warnings.push('New app profiles enabled. Only open registrations after release approval.');
    if (callsAllowed(env)) warnings.push('Calls enabled: usage may be billed; no guaranteed hard spending cap.');
    if (env.MEDIA_STORAGE_MODE === 'supabase') warnings.push('External storage enabled: verify private bucket access, backups and egress costs.');
    if (!env.RESEND_API_KEY || !env.EMAIL_FROM) warnings.push('Recruitment email delivery needs a configured provider. Supabase Auth SMTP is separate.');
    return { errors, warnings };
}
