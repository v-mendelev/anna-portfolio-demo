/**
 * Lets plain `node` load site modules whose relative imports have no file
 * extension. TypeScript, Astro, Vitest and Playwright resolve those on their
 * own; Node does not, and it runs the live smoke test after a deploy.
 * Only a relative import that Node could not find is tried again with ".ts".
 */
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (!/^\.{1,2}\//.test(specifier) || /\.\w+$/.test(specifier)) throw error;
      return nextResolve(`${specifier}.ts`, context);
    }
  },
});
