const idPattern = /^[a-f0-9]{32}$/;
export const linkId = (id) => typeof id === 'string' ? id.replace(/-/g, '').toLowerCase() : '';

export const parseProfileLink = (value) => {
	const remaining = value?.expiresAt - Date.now();
	if (value?.version !== 1 || value.action !== 'authorizeProfile' ||
		!Number.isSafeInteger(value.expiresAt) || remaining <= 0 || remaining > 240000 ||
		typeof value.code !== 'string' || !/^\d{6}$/.test(value.code) ||
		![value.requestId, value.serverId].every((id) => typeof id === 'string' && idPattern.test(id))) {
		throw new Error('Invalid or expired profile link. Start again in Home.');
	}
	const {requestId, serverId, expiresAt, code} = value;
	return {action: 'authorizeProfile', requestId, serverId, expiresAt, code};
};

export const returnToHome = (request, userId) => new Promise((resolve, reject) => {
	const bridge = new window.PalmServiceBridge();
	const result = {version: 1, requestId: request.requestId, serverId: request.serverId,
		action: userId ? 'profileAuthorized' : 'cancelProfileLink'};
	if (userId) result.userId = userId;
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
