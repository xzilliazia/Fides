module.exports = {
  preset: "jest-expo",
  rootDir: "..",
  testMatch: ["<rootDir>/e2e/**/*.e2e.test.ts?(x)"],
  setupFiles: ["<rootDir>/e2e/setup/env.ts"],
  setupFilesAfterEnv: ["<rootDir>/e2e/setup/mocks.ts"],
  moduleNameMapper: {
    "^@/assets/(.*)$": "<rootDir>/assets/$1",
    "^@/(.*)$": "<rootDir>/src/$1",
  },
  transformIgnorePatterns: [
    "/node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|@expo-google-fonts|react-navigation|@react-navigation|@sentry/react-native|native-base|standard-navigation|@supabase))",
    "/node_modules/react-native-reanimated/plugin/",
    "/node_modules/@react-native/babel-preset/",
  ],
  clearMocks: true,
  testPathIgnorePatterns: ["/node_modules/", "/dist/"],
};
