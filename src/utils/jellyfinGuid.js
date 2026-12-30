const GUID = /^(?:[0-9a-f]{32}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i;
export const normalizeJellyfinGuid = (value) => typeof value === 'string' && GUID.test(value) ? value.replace(/-/g, '').toLowerCase() : '';
