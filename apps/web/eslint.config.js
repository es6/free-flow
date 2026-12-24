import parser from '@typescript-eslint/parser'

export default [
  {
    files: ['src/**/*.{ts,tsx}', 'tests/**/*.{ts,tsx}'],
    languageOptions: { parser },
    rules: {
      curly: ['error', 'all'],
      'no-nested-ternary': 'error',
      'no-fallthrough': 'error',
      'no-duplicate-case': 'error',
      'no-unreachable': 'error',
    },
  },
]
