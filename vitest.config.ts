import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * Модульные тесты бизнес-логики мобильного клиента. Покрытие — по критичным модулям:
 * правила офлайн-проверки билетов, очередь сканов волонтёра, валидация форм, форматирование мест и дат.
 * Порог 60 % (ЛР9), отчёт в coverage/.
 */
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    reporters: ['default', ['junit', { outputFile: 'reports/unit-junit.xml' }]],
    coverage: {
      provider: 'v8',
      include: ['src/lib/scan-rules.ts', 'src/lib/offline-scans.ts', 'src/lib/validation.ts', 'src/lib/format.ts'],
      reporter: ['text', 'html', 'lcov', 'json-summary'],
      reportsDirectory: 'coverage',
      thresholds: { lines: 60, functions: 60, branches: 60, statements: 60 },
    },
  },
});
