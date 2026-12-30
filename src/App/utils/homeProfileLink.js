const idPattern = /^[a-f0-9]{32}$/;
export const linkId = (id) => typeof id === 'string' ? id.replace(/-/g, '').toLowerCase() : '';

export const parseProfileLink = (value) => {
	const remaining = value?.expiresAt - Date.now();
	if (!value ||
		!Number.isSafeInteger(value.expiresAt) || remaining <= 0 || remaining > 240000 ||
		![value.requestId, value.serverId].every((id) => typeof id === 'string' && idPattern.test(id))) {
		throw new Error('Invalid or expired profile link. Start again in Home.');
	}
	const {requestId, serverId, expiresAt, code} = value;
	const validCode = (item) => typeof item === 'string' && /^\d{6}$/.test(item);
	if (value.version === 1 && value.action === 'authorizeProfile' && validCode(code)) {
		return {action: 'authorizeProfile', requestId, serverId, expiresAt, code};
	}
	const {slots} = value;
	if (value.version === 3 && value.action === 'profilesSaved' &&
		typeof value.linkId === 'string' && idPattern.test(value.linkId) &&
		typeof value.signature === 'string' && /^[a-f0-9]{128}$/.test(value.signature) &&
		Array.isArray(slots) && slots.length && slots.length <= 3 && new Set(slots).size === slots.length &&
		slots.every((slot) => typeof slot === 'string' && /^[123]$/.test(slot))) {
		return {version: 3, action: 'profilesSaved', requestId, serverId, expiresAt,
			linkId: value.linkId, slots: [...slots], signature: value.signature};
	}
	if ([2, 3].includes(value.version) && value.action === 'authorizeProfiles' && Array.isArray(slots) &&
		slots.length > 0 && slots.length <= 3 &&
		slots.every((slot, index) => slot?.slotId === String(index + 1) && validCode(slot.code)) &&
		new Set(slots.map((slot) => slot.code)).size === slots.length) {
		return {version: value.version, action: 'authorizeProfiles', requestId, serverId, expiresAt,
			slots: slots.map((slot) => ({slotId: slot.slotId, code: slot.code}))};
	}
	throw new Error('Invalid profile request. Start again in Home.');
};

export const returnToHome = (request, payload) => new Promise((resolve, reject) => {
	const bridge = new window.PalmServiceBridge();
	const batch = Boolean(request.slots);
	const result = {version: request.version || (batch ? 2 : 1), requestId: request.requestId, serverId: request.serverId,
		action: 'cancelProfileLink'};
	if (request.action === 'profilesSaved') {
		result.action = 'switchingResults';
		result.slots = payload || [];
	} else if (batch && payload) {
		result.action = 'profilesAuthorized';
		result.results = payload;
	} else if (payload) {
		result.action = 'profileAuthorized';
		result.userId = payload;
	}
	const timer = setTimeout(reject, 5000);
	bridge.onservicecallback = (message) => {
		clearTimeout(timer);
		try {
			if (JSON.parse(message).returnValue === true) resolve();
			else reject();
		} catch { reject(); }
	};
	bridge.call('luna://com.webos.applicationManager/launch', JSON.stringify({
		id: 'tld.my.minimalhome', params: {breezyfinProfileLink: result}
	}));
});
