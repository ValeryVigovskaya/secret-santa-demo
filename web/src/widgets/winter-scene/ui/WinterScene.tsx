import type { CSSProperties } from 'react';
import { create } from 'zustand';

interface SnowState {
  snow: boolean;
  toggleSnow: () => void;
}

export const useSnow = create<SnowState>((set) => ({
  snow: true,
  toggleSnow: () => set((state) => ({ snow: !state.snow })),
}));

const particles = Array.from({ length: 42 }, (_, index) => {
  const x = (index * 47 + 8) % 100;
  const duration = 14 + (index * 13) % 19;
  return {
    '--x': x + '%',
    '--size': (index % 9 === 0 ? 4 : 1 + index % 3) + 'px',
    '--duration': duration + 's',
    '--delay': -(1 + (index * 11) % duration) + 's',
    '--opacity': (3 + index % 6) / 10,
  } as CSSProperties;
});

export function WinterScene() {
  const snow = useSnow((state) => state.snow);
  return (
    <div className="winter-scene" aria-hidden="true">
      {snow && particles.map((style, index) => <i className="snowflake" key={index} style={style} />)}
    </div>
  );
}

export function SantaIllustration() {
  return (
    <picture className="santa-illustration" aria-hidden="true">
      <source media="(min-width: 821px)" srcSet="/winter-scene.jpg" />
      <img alt="" width="1500" height="1000" />
    </picture>
  );
}
