export const ENTRY_POINT = '0x0000000071727de22e5e9d8baf0edac6f37da032';
export const BEFORE_EXECUTION = '0xbb47ee3e183a558b1a2ff0874b079f3fc5478b7454eacf2bfc5af2ff5878f972';
export const USER_OPERATION = '0x49628fd1471006c1482da88028e9ce4dbb080b815c9b0344d39e5a8e6ec1419f';
export const ACCOUNT_DEPLOYED = '0xd51a9c61267aa6196961883ecf5ff2da6619c37dac0fa92122513fb32c032d2d';
export const APARTMENT_FILTERS = [{ address: ENTRY_POINT }];

export const apartmentMapSample = {
  filters: APARTMENT_FILTERS, everyMs: 120_000, blocks: 24,
  matches: log => !log?.removed && log?.address?.toLowerCase() === ENTRY_POINT &&
    [USER_OPERATION, ACCOUNT_DEPLOYED].includes(log.topics?.[0]?.toLowerCase()),
};
