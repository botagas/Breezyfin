export function samples() {
	const canvas = document.createElement('canvas');
	canvas.width = 400;
	canvas.height = 225;
	const context = canvas.getContext('2d');
	return Array.from({length: 42}, (_, i) => {
		const gradient = context.createLinearGradient(0, 0, 400, 225);
		gradient.addColorStop(0, 'hsl(' + (180 + i * 19) + ',55%,38%)');
		gradient.addColorStop(1, '#121e28');
		context.fillStyle = gradient;
		context.fillRect(0, 0, 400, 225);
		context.fillStyle = '#ffffff';
		context.font = '54px sans-serif';
		context.fillText(String(i + 1).padStart(2, '0'), 32, 175);
		return {src: canvas.toDataURL('image/jpeg'), title: i % 4 ? 'Sample ' + (i + 1) :
			'A long sample title for the Lightning Library prototype', meta: '2026', badge: i % 5 ? '' : 'Watched'};
	});
}
