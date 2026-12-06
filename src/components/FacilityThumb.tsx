import React, { useEffect, useRef } from 'react';
import { renderFacilityThumbnail } from '../game/sprites';
import { FacilityDef } from '../game/types';

interface FacilityThumbProps {
  def: FacilityDef;
  golden?: boolean;
  size?: number;
  className?: string;
}

export const FacilityThumb: React.FC<FacilityThumbProps> = ({
  def,
  golden = false,
  size = 56,
  className = '',
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (ref.current) {
      renderFacilityThumbnail(ref.current, def, golden);
    }
  }, [def, golden]);

  return (
    <canvas
      ref={ref}
      width={size}
      height={size}
      className={`rounded-lg border border-white/10 shrink-0 pixelated ${className}`}
    />
  );
};
