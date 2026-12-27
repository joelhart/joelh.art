import React from 'react';
import { getItemDef } from '../data/items';
import { getItemIconDataUrl } from '../phaser/PixelArtFactory';

interface ItemIconProps {
  itemId: string;
  size?: number;
}

export const ItemIcon: React.FC<ItemIconProps> = ({ itemId, size = 28 }) => {
  const def = getItemDef(itemId);
  const src = getItemIconDataUrl(itemId);

  if (!src) {
    return (
      <span
        className="inline-block rounded-sm"
        style={{ width: size, height: size, backgroundColor: def?.iconColor ?? '#64748b' }}
      />
    );
  }

  return (
    <img
      src={src}
      alt={def?.name ?? itemId}
      width={size}
      height={size}
      className="pixel-img pointer-events-none select-none shrink-0"
      draggable={false}
    />
  );
};
