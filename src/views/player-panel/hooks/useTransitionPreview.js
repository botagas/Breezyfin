import {useEffect, useMemo, useRef, useState} from 'react';
import {getTransitionPreview, previewSourceKey} from '../utils/transitionPreview';

export const useTransitionPreview = ({item, source, seconds, getTileUrl, getPreviewItem, previewScope}) => {
	const itemId = item?.Id;
	const sourceId = itemId && source?.__itemId === itemId ? source.Id : null;
	const scope = `${previewScope}:${itemId}`;
	const owner = sourceId && `${scope}:${previewSourceKey(sourceId)}`;
	const supplied = source?.__trickplay ?? item?.Trickplay;
	const lookup = useRef(null);
	const [result, setResult] = useState(null);
	const resolved = result?.owner === owner;
	const needsLookup = owner && getPreviewItem && !supplied && (item.Type === 'Movie' || item.Type === 'Episode');

	useEffect(() => {
		if (!needsLookup || resolved) return undefined;
		// Share the pending or completed lookup across a temporary source detach.
		if (lookup.current?.owner !== owner) {
			lookup.current = {
				owner,
				request: getPreviewItem(itemId)
					.then(data => data?.Id === itemId ? data.Trickplay : null)
					.catch(() => null)
			};
		}
		let active = true;
		lookup.current.request.then(metadata => {
			if (active) setResult({owner, manifest: metadata});
		});
		return () => { active = false; };
	}, [getPreviewItem, itemId, needsLookup, owner, resolved]);

	const manifest = supplied ?? (resolved ? result.manifest : null);
	const frame = useMemo(() => getTransitionPreview(source, seconds, manifest), [manifest, seconds, source]);
	const url = owner && frame && getTileUrl?.(itemId, sourceId, frame.width, frame.index);
	const key = url && `${owner}:${frame.width}:${frame.index}`;
	const current = useMemo(() => url ? {scope, owner, key, url} : null, [scope, owner, key, url]);
	const [retained, setRetained] = useState(null);
	useEffect(() => {
		if (current) setRetained(current);
		else if (owner && retained?.owner !== owner) setRetained(null);
	}, [current, owner, retained?.owner]);

	const reusable = retained?.scope === scope && (!owner || owner === retained.owner);
	return {
		crop: current ? frame.style : null,
		sheet: current || (reusable ? retained : null),
		pending: seconds > 0 && (!owner || (needsLookup && !resolved))
	};
};
