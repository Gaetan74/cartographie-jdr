import { describe, expect, it } from 'vitest';
import { BUILTIN_ASSETS } from '../src/assets/builtin';
import { DECOR_SOURCES, DECOR_THEMES } from '../src/assets/decors';
import { lightPresetFor } from '../src/model/lights';

describe('décors à thème', () => {
  const byId = new Map(BUILTIN_ASSETS.map((a) => [a.id, a]));

  it('identifiants uniques dans toute la bibliothèque', () => {
    expect(byId.size).toBe(BUILTIN_ASSETS.length);
  });

  it('chaque décor appartient à un thème', () => {
    const tags = DECOR_THEMES.map((t) => t.tag);
    for (const s of DECOR_SOURCES) expect(s.tags.some((t) => tags.includes(t)), s.id).toBe(true);
  });

  it('chaque thème propose au moins six objets', () => {
    for (const t of DECOR_THEMES) expect(BUILTIN_ASSETS.filter((a) => a.tags.includes(t.tag)).length, t.label).toBeGreaterThanOrEqual(6);
  });

  it('le foyer de forge, les cierges et l\'encens éclairent', () => {
    for (const id of ['foyer-forge', 'porte-cierges', 'brule-encens', 'table-etude']) expect(lightPresetFor(byId.get(id)), id).not.toBeNull();
    expect(lightPresetFor(byId.get('enclume'))).toBeNull();
  });

  it('les images sont des SVG valides', () => {
    for (const s of DECOR_SOURCES) {
      const svg = decodeURIComponent(byId.get(s.id)!.url.split(',')[1]);
      expect(svg.startsWith('<svg'), s.id).toBe(true);
      expect(svg).not.toContain('undefined');
      expect(svg).not.toContain('NaN');
    }
  });
});
