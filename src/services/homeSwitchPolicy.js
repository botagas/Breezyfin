const key = 'breezyfin_home_switch_key_v1';
let blocked = false;
const validKey = (value) => typeof value === 'string' && /^04[a-f0-9]{128}$/.test(value);
const bytes = (hex) => Uint8Array.from(hex.match(/../g), (pair) => parseInt(pair, 16));

export const pairedHome = () => {
	try {
		const value = localStorage.getItem(key);
		return !blocked && validKey(value) ? value : null;
	} catch { return null; }
};

export const setPairedHome = (value) => {
	blocked = true;
	try {
		if (value === null) localStorage.removeItem(key);
		else if (validKey(value)) localStorage.setItem(key, value);
		else return false;
		if (localStorage.getItem(key) !== value) return false;
		blocked = false;
		return true;
	} catch { return false; }
};

export const homeFingerprint = async (value) => {
	if (!validKey(value)) return '';
	const digest = await crypto.subtle.digest('SHA-256', bytes(value));
	return Array.from(new Uint8Array(digest).slice(0, 8), (n) => n.toString(16).padStart(2, '0')).join('').toUpperCase().match(/..../g).join(' ');
};

const verified = new WeakMap();

// An interactive continuation cannot reuse a signature for a later automatic switch.
export const requireHomeConfirmation = (request) => verified.delete(request);
const fresh = (time) => {
	if (!Number.isSafeInteger(time)) return false;
	const age = Date.now() - time;
	return age >= 0 && age < 30000;
};

export const verifyHomeData = async (publicKey, signature, fields) => {
	if (!validKey(publicKey) || typeof signature !== 'string' || !/^[a-f0-9]{128}$/.test(signature)) return false;
	try {
		const signer = await crypto.subtle.importKey('raw', bytes(publicKey), {name: 'ECDSA', namedCurve: 'P-256'}, false, ['verify']);
		return await crypto.subtle.verify({name: 'ECDSA', hash: 'SHA-256'}, signer, bytes(signature),
			new TextEncoder().encode(JSON.stringify(fields)));
	} catch { return false; }
};

export const verifyHomeSignature = async (request, proof) => {
	const publicKey = pairedHome();
	if (!publicKey || request.profilePolicy !== 'match-home' || !fresh(proof?.time)) return;
	const {version, action, profilePolicy, requestId, serverId, userId, itemId, serverUrl} = request;
	const data = [version, action, profilePolicy, requestId, serverId, userId, itemId, serverUrl, proof.time];
	if (await verifyHomeData(publicKey, proof.signature, data)) verified.set(request, {publicKey, time: proof.time});
};

// A restart clears the in-memory inbox. Keep automatic activations one-use across reloads.
export const consumePairedSwitch = (request) => {
	const proof = verified.get(request);
	if (!proof || !fresh(proof.time) || pairedHome() !== proof.publicKey) return false;
	verified.delete(request);
	try {
		const receipts = 'breezyfin_home_switch_receipts_v1';
		const raw = localStorage.getItem(receipts);
		const ids = raw === null ? [] : JSON.parse(raw);
		if (!Array.isArray(ids) || ids.includes(request.requestId)) return false;
		const next = JSON.stringify([...ids.slice(-127), request.requestId]);
		localStorage.setItem(receipts, next);
		return localStorage.getItem(receipts) === next;
	} catch { return false; }
};
