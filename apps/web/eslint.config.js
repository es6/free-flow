import parser from '@typescript-eslint/parser'

export default [
  {
    files: ['src/**/*.{ts,tsx}', 'tests/**/*.{ts,tsx}', 'preview/**/*.ts', '*.config.ts'],
    languageOptions: { parser },
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'FunctionDeclaration[generator=false], VariableDeclarator > FunctionExpression.init[generator=false]',
          message: 'Use a const arrow for a named function.',
        },
        {
          selector:
            'VariableDeclaration[kind!="const"] > VariableDeclarator > ArrowFunctionExpression.init',
          message: 'Bind named arrows with const.',
        },
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}', 'tests/**/*.{ts,tsx}'],
    rules: {
      curly: ['error', 'all'],
      'no-nested-ternary': 'error',
      'no-fallthrough': 'error',
      'no-duplicate-case': 'error',
      'no-unreachable': 'error',
    },
  },
]
