import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC conserva los metadatos de los decoradores que necesita NestJS
export default defineConfig({
  plugins: [swc.vite({ jsc: { target: 'es2022', parser: { syntax: 'typescript', decorators: true }, transform: { legacyDecorator: true, decoratorMetadata: true } } })],
  test: { globalSetup: './test/base.ts', fileParallelism: false, testTimeout: 20_000, hookTimeout: 60_000 },
});
