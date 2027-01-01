/** F153 Gym feed: the round face of a person: the photo, else the initials (also when the photo does not load). */
import { Image } from 'expo-image';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { color, type } from '@/theme/tokens';

import { initialsOf } from '../mateProfile';

export function FeedFace({ name, uri, size = 40 }: { name: string; uri: string | null; size?: number }) {
  const [broken, setBroken] = useState<string | null>(null);
  const shown = uri && broken !== uri ? uri : null;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', flexShrink: 0, backgroundColor: color.surfaceRaised, borderWidth: 1, borderColor: color.border, alignItems: 'center', justifyContent: 'center' }}
    >
      {shown ? (
        <Image source={{ uri: shown }} style={{ width: size, height: size }} contentFit="cover" cachePolicy="memory" accessible={false} onError={() => setBroken(shown)} />
      ) : (
        <Text maxFontSizeMultiplier={1} style={{ fontFamily: type.heading, fontSize: Math.round(size * 0.36), color: color.inkSecondary }}>
          {initialsOf(name)}
        </Text>
      )}
    </View>
  );
}
