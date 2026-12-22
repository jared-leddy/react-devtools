export default [
    {
        files: ['scripts/official-hook.test.mjs'],
        languageOptions: {
            globals: { setTimeout: 'readonly', clearTimeout: 'readonly' }
        }
    },
    {
        files: [
            'docs/recovery/r05/*.mjs',
            'docs/recovery/r06/*.mjs',
            'docs/recovery/r07/*.mjs',
            'docs/recovery/r08/*.mjs',
            'docs/recovery/r09/*.mjs',
            'docs/recovery/r10/*.mjs'
        ],
        languageOptions: {
            globals: {
                process: 'readonly',
                setTimeout: 'readonly',
                clearTimeout: 'readonly',
                scrollY: 'readonly',
                fetch: 'readonly',
                window: 'readonly',
                document: 'readonly'
            }
        }
    },
    {
        files: ['scripts/session-integration.test.mjs'],
        languageOptions: { globals: { structuredClone: 'readonly' } }
    },
    {
        files: ['**/*.mjs'],
        rules: {
            'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
            'no-undef': 'error'
        },
        languageOptions: { globals: { console: 'readonly', URL: 'readonly' } }
    }
];
