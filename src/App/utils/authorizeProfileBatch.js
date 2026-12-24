export const authorizeProfileBatch = async ({keys, slots, accounts, approve, valid, progress, stopped}) => {
	if (!keys.length || keys.length > slots.length || new Set(keys).size !== keys.length ||
		keys.some((key) => !accounts.some((a) => a.key === key && !a.error))) throw new Error('Invalid selection');
	const results = [];
	for (const [index, key] of keys.entries()) {
		if (!valid()) return null;
		const {slotId, code} = slots[index];
		let success = false;
		if (!stopped()) {
			progress(index);
			try { success = await approve(key, code); } catch { /* Continue with the remaining profiles. */ }
		}
		if (!valid()) return null;
		results.push(success ? {slotId, userId: key, active: accounts.some((a) => a.key === key && a.active), status: 'authorized'} : {slotId, status: 'authorizationFailed'});
	}
	return results;
};
