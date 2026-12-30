// Activation follows the tested TV runtime. The memory bucket is not free GPU memory.
export const getLibraryGridProfile = ({webos, version, chrome}, deviceMemory) => {
	const optimized = webos === true && Number.isFinite(version) && version >= 25 &&
		Number.isFinite(chrome) && chrome >= 120;
	return {
		optimized,
		layered: optimized && Number.isFinite(deviceMemory) && deviceMemory >= 2
	};
};
