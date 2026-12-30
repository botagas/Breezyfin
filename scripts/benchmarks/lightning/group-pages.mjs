export function groupPages({api, request, sheet, panel, rows, message, openItem}) {
	let groups, preview;
	const choices = rows.flatMap(row => row.items).filter(item => !item.type || ['Movie', 'Episode'].includes(item.type));
	const itemPicker = () => sheet.open('queue', 'Choose a title', choices.map(item => ({
		label: item.title, value: item.meta, run() { preview.item = item; panel.draw(); }
	})), {hint: 'Only this preview will change.'});
	function room(source, role, group) {
		preview = {source, role, group, item: choices[0], ready: false};
		panel.draw();
	}
	function details(group) {
		sheet.open('groupInfo', group.title, [
			{label: 'Participants', value: String(group.count), keep: true},
			{label: 'Preview as participant', run: () => room('syncPlay', 'Participant', group)},
			{label: 'Back'}
		], {hint: 'The lab will not join the group.'});
	}
	function refresh() {
		void request.run('Loading SyncPlay groups', api.groups, list => {
			groups = list;
			panel.draw();
			if (groups.length) showGroups();
		}, () => message('SyncPlay groups unavailable', 'Back to return'));
	}
	function showGroups() {
		sheet.open('groups', 'Available groups', groups.map(group => ({
			label: group.title, value: group.count + ' online', run: () => details(group)
		})), {hint: 'Select a group to view its details. The lab will not join it.'});
	}
	function previewRows() {
		const {group, item, role, ready} = preview;
		return [
			{label: group?.title || 'Preview room', value: role, hint: 'This local preview does not reflect the live queue.'},
			{label: 'Title', value: item?.title || 'No titles', run: choices.length ? itemPicker : undefined},
			{label: 'Ready to watch', value: ready ? 'Yes' : 'No', run() { preview.ready = !ready; }},
			...(item ? [{label: 'Open title details', run: () => openItem(item)}] : []),
			{label: 'Leave preview', run() { preview = undefined; }}
		];
	}
	function local(source) {
		return [
			{label: 'Preview as host', run: () => room(source, 'Host')},
			{label: 'Preview as participant', run: () => room(source, 'Participant')}
		];
	}
	return [
		{
			route: 'syncPlay', label: 'SyncPlay', title: 'Jellyfin groups', access: 'Read only',
			hint: 'The lab can list groups. The lab cannot join or control a group.',
			rows() {
				if (preview?.source === 'syncPlay') return previewRows();
				const actions = [];
				if (api) {
					if (groups?.length) actions.push({label: 'View groups', value: String(groups.length), run: showGroups});
					actions.push({label: groups ? 'Refresh groups' : 'Find groups', value: groups?.length === 0 ? 'None available' : '', run: refresh});
				}
				return actions.concat(local('syncPlay'));
			}
		},
		{
			route: 'watchParty', label: 'Watch Party', title: 'Watch Party', access: 'Local preview',
			hint: 'This preview does not connect to a room server or send invitations.',
			rows: () => preview?.source === 'watchParty' ? previewRows() : local('watchParty')
		}
	];
}
