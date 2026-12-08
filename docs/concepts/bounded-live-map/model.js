// Page-local UI state only. Viewport changes cannot mutate a flight or its map framing.
export const canEnlarge = ({ width, height }) => width >= 1200 && height >= 768;
export const createState = () => ({ enlarged: false, chartOpen: false });
export const toggleSize = (state, viewport) => canEnlarge(viewport) ? { ...state, enlarged: !state.enlarged } : state;
export const resize = (state, viewport) => state.enlarged && !canEnlarge(viewport) ? { ...state, enlarged: false } : state;
export const chart = (state, open) => ({ ...state, chartOpen: !!open });
