import { describe, expect, it } from 'vitest';
import { labRoutes } from './lab';

describe('component lab', () => {
  it('exists only when asked for, and never in a deploy build', () => {
    expect(labRoutes({})).toEqual([]);
    expect(labRoutes({ COMPONENT_LAB: 'true', DEPLOY_TARGET: 'timeweb' })).toEqual([]);
    expect(labRoutes({ COMPONENT_LAB: '1' })).toHaveLength(1);
    for (const DEPLOY_TARGET of ['timeweb', 'github-pages'])
      expect(() => labRoutes({ COMPONENT_LAB: '1', DEPLOY_TARGET })).toThrow(/tests only/);
  });
});
