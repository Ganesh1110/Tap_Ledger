/* eslint-env jest */
jest.mock('react-native-get-random-values', () => ({}));
jest.mock('@react-native-documents/picker', () => ({
  pick: jest.fn(),
  types: {
    allFiles: '*/*',
    csv: 'text/csv',
    json: 'application/json',
    plainText: 'text/plain',
  },
  errorCodes: { OPERATION_CANCELED: 'OPERATION_CANCELED' },
  isErrorWithCode: jest.fn(() => false),
}));

jest.mock('@react-native-async-storage/async-storage', () => {
  let store = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async k => (k in store ? store[k] : null)),
      setItem: jest.fn(async (k, v) => {
        store[k] = String(v);
      }),
      removeItem: jest.fn(async k => {
        delete store[k];
      }),
      multiRemove: jest.fn(async ks => {
        ks.forEach(k => delete store[k]);
      }),
      clear: jest.fn(async () => {
        store = {};
      }),
    },
  };
});
