export const HOUR_MS = 60 * 60_000;
export const hourStart = now => Math.floor(now / HOUR_MS) * HOUR_MS;
export const inHour = (event, start) => event.at >= start && event.at < start + HOUR_MS;
export const eventKey = ({ ref }) => ref.tx + ':' + ref.logIndex;
export const eventOrder = (a, b) => a.block - b.block || a.ref.logIndex - b.ref.logIndex;
export const coverBlock = (blocks, block) => blocks ? [Math.min(block, blocks[0]), Math.max(block, blocks[1])] : [block, block];
