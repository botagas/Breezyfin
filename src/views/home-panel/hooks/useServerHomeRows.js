import {useCallback, useEffect, useState} from 'react';
import jellyfinService from '../../../services/jellyfinService';
import {
	loadServerHomeRowsProgressively,
	selectServerHomeRowsToLoad,
	SERVER_HOME_ROW_STATUS
} from '../../../utils/serverHomeRows';
import {normalizeDiscoveryMediaItem} from '../../../utils/discoveryMediaItems';

export const HOME_ROW_PREVIEW_LIMIT = 10;
const SERVER_HOME_INITIAL_RENDER_COUNT = 8;
const SERVER_HOME_RENDER_AHEAD = 6;

const resetUnsettledServerHomeRows = (rows) => (
	(Array.isArray(rows) ? rows : []).map((row) => (
		row.status === SERVER_HOME_ROW_STATUS.LOADING
			? {...row, items: null, loading: false, status: SERVER_HOME_ROW_STATUS.PENDING, error: null}
			: row
	))
);

export const useServerHomeRows = ({cachedContent, isActive, serverHomeLoadBatchIdRef, reportHomeSectionsDiagnostic}) => {
	const [serverHomeRows, setServerHomeRows] = useState(() => resetUnsettledServerHomeRows(cachedContent?.serverHomeRows));
	const [serverHomeActive, setServerHomeActive] = useState(() => cachedContent?.serverHomeActive === true);
	const [activatedRowCount, setActivatedRowCount] = useState(2);
	const [serverHomeRenderCount, setServerHomeRenderCount] = useState(SERVER_HOME_INITIAL_RENDER_COUNT);

	const resetServerWindow = useCallback(() => {
		setActivatedRowCount(2);
		setServerHomeRenderCount(SERVER_HOME_INITIAL_RENDER_COUNT);
	}, []);

	useEffect(() => {
		if (!isActive || !serverHomeActive) return;
		const pendingRows = selectServerHomeRowsToLoad(serverHomeRows, activatedRowCount);
		if (pendingRows.length === 0) return;
		const batchId = serverHomeLoadBatchIdRef.current;
		const pendingKeys = new Set(pendingRows.map((row) => row.key));
		setServerHomeRows((rows) => rows.map((row) => (
			pendingKeys.has(row.key) ? {
				...row,
				loading: true,
				status: SERVER_HOME_ROW_STATUS.LOADING,
				error: null
			} : row
		)));
		loadServerHomeRowsProgressively(pendingRows, async (row) => {
			if (row.descriptor.kind === 'Discovery' && row.descriptor.feed) {
				const response = await jellyfinService.getDiscoveryFeed(row.descriptor.feed, {
					limit: HOME_ROW_PREVIEW_LIMIT,
					startIndex: 0
				});
				if (response?.available !== true) return response;
				return {
					...response,
					result: {
						...response.result,
						items: response.result.items.map(normalizeDiscoveryMediaItem)
					}
				};
			}
			return jellyfinService.getBreezyfinHomeSectionItems(
				row.descriptor.pluginSectionId,
				HOME_ROW_PREVIEW_LIMIT,
				0
			);
		}, {
			onSettled: ({key, row, response, error, latencyMs}) => {
				if (batchId !== serverHomeLoadBatchIdRef.current) return;
				const available = response?.available === true;
				const items = available && Array.isArray(response?.result?.items)
					? response.result.items
					: [];
				const diagnosticReason = available
					? null
					: (response?.diagnosticReason || error?.name || 'request-failed');
				setServerHomeRows((rows) => rows.map((entry) => (
					entry.key === key
						? {
							...entry,
							items,
							loading: false,
							status: available
								? (items.length > 0 ? SERVER_HOME_ROW_STATUS.READY : SERVER_HOME_ROW_STATUS.EMPTY)
								: (row?.descriptor?.kind === 'Discovery'
									? SERVER_HOME_ROW_STATUS.EMPTY
									: SERVER_HOME_ROW_STATUS.ERROR),
							error: available ? null : {
								reason: diagnosticReason,
								message: response?.message || error?.message || 'This Home section could not be loaded.'
							}
						}
						: entry
				)));
				reportHomeSectionsDiagnostic('lazy-row-settled', {
					sectionId: row?.descriptor?.pluginSectionId || null,
					title: row?.descriptor?.title || '',
					kind: row?.descriptor?.kind || 'JellyfinItems',
					feed: row?.descriptor?.feed || null,
					available,
					itemCount: available ? items.length : null,
					latencyMs,
					diagnosticReason
				});
			}
		}).then((loadedRows) => {
			if (batchId !== serverHomeLoadBatchIdRef.current) return;
			reportHomeSectionsDiagnostic('lazy-row-load', {
				requestedRowCount: loadedRows.length,
				availableRowCount: loadedRows.filter(({response, error}) => !error && response?.available === true).length,
				rowItemCounts: loadedRows.map(({response}) => (
					response?.available === true ? response.result.items.length : null
				)),
				rowLatenciesMs: loadedRows.map(({latencyMs}) => latencyMs),
				failureReasons: loadedRows
					.filter(({response, error}) => error || response?.available !== true)
					.map(({response, error}) => response?.diagnosticReason || error?.name || 'unavailable')
			});
		}).catch((error) => {
			if (batchId !== serverHomeLoadBatchIdRef.current) return;
			reportHomeSectionsDiagnostic('lazy-row-load', {
				available: false,
				errorName: error?.name || 'Error',
				message: String(error?.message || 'Home section row request failed').slice(0, 240)
			});
		});
	}, [activatedRowCount, isActive, reportHomeSectionsDiagnostic, serverHomeActive, serverHomeLoadBatchIdRef, serverHomeRows]);

	const handleRowVisible = useCallback((rowIndex) => {
		setActivatedRowCount((currentCount) => Math.max(currentCount, rowIndex + 2));
		if (serverHomeActive) {
			setServerHomeRenderCount((currentCount) => Math.min(
				serverHomeRows.length,
				Math.max(currentCount, rowIndex + SERVER_HOME_RENDER_AHEAD)
			));
		}
	}, [serverHomeActive, serverHomeRows.length]);

	const handleRetryServerHomeRow = useCallback((sectionKey) => {
		const rowIndex = serverHomeRows.findIndex((row) => row.key === sectionKey);
		if (rowIndex < 0) return;
		setActivatedRowCount((currentCount) => Math.max(currentCount, rowIndex + 1));
		setServerHomeRows((rows) => rows.map((row) => (
			row.key === sectionKey ? {
				...row,
				items: null,
				loading: false,
				status: SERVER_HOME_ROW_STATUS.PENDING,
				error: null
			} : row
		)));
	}, [serverHomeRows]);

	return {
		serverHomeRows, setServerHomeRows, serverHomeActive, setServerHomeActive, serverHomeRenderCount,
		resetServerWindow, handleRowVisible, handleRetryServerHomeRow
	};
};
