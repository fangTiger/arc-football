const latest = new Map();
export const latestCityQueryState = key => latest.get(key);
export const setCityQueryState = (key, state) => latest.set(key, state);
