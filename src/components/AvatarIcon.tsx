import { Castle, Crown, Feather, Flame, Sparkles, Swords } from 'lucide-react';
import type { AvatarId } from '../types/game';

interface AvatarIconProps {
  avatarId: AvatarId;
  className?: string;
}

export function AvatarIcon({ avatarId, className = 'h-4 w-4' }: AvatarIconProps) {
  switch (avatarId) {
    case 'quill':
      return <Feather className={className} />;
    case 'knight':
      return <Swords className={className} />;
    case 'owl':
      return <Sparkles className={className} />;
    case 'crown':
      return <Crown className={className} />;
    case 'lantern':
      return <Flame className={className} />;
    case 'rook':
      return <Castle className={className} />;
  }
}
