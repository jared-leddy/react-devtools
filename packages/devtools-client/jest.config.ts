import type { Config } from '@jest/types';

const config: Config.InitialOptions = {
    collectCoverageFrom: [
        'src/**/*.{ts,tsx}',
        '!src/**/*.d.ts',
        '!src/main.tsx',
        '!src/pages/**'
    ],
    coverageDirectory: 'coverage',
    coverageReporters: ['text', 'html', 'lcov'],
    coverageThreshold: {
        global: {
            branches: 80,
            functions: 80,
            lines: 80,
            statements: 80
        }
    },
    moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json'],
    moduleNameMapper: {
        '^(\\.{1,2}/.*)\\.js$': '$1',
        '^@devtools/core/browser$': '<rootDir>/../devtools-core/src/browser.ts',
        '^@devtools/kit$': '<rootDir>/tests/kitMock.ts',
        '^@devtools/ui$': '<rootDir>/tests/uiMock.tsx',
        '^@devtools/ui/kit$': '<rootDir>/../devtools-ui/src/kit/index.ts',
        '^shiki(/.*)?$': '<rootDir>/../devtools-ui/tests/shikiKitMock.ts',
        '^@devtools/ui/style.css$': 'identity-obj-proxy',
        '\\.(css)$': 'identity-obj-proxy'
    },
    globals: { __DEVTOOLS_VERSION__: '0.0.0-test' },
    rootDir: '.',
    setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
    testEnvironment: 'jsdom',
    testRegex: 'tests/.*\\.test\\.tsx?$',
    transform: {
        '^.+\\.(ts|tsx)$': [
            'ts-jest',
            {
                diagnostics: { exclude: ['**/devtools-ui/**'] },
                tsconfig: 'tsconfig.test.json'
            }
        ]
    }
};

export default config;
