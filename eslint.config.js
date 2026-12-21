import eslintConfigLove from 'eslint-config-love'
import eslintConfigPrettier from 'eslint-config-prettier'

export default [
  eslintConfigLove,
  eslintConfigPrettier,
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      'no-console': ['error', { allow: ['log', 'warn', 'error'] }]
    }
  },
  {
    files: ['src/index.ts'],
    rules: {
      '@typescript-eslint/prefer-destructuring': 'off'
    }
  },
  {
    ignores: ['dist', 'eslint.config.js']
  }
]
