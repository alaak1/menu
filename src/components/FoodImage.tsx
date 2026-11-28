import { Image } from 'expo-image';
import { useQuery } from '@tanstack/react-query';
import { View, type ViewStyle } from 'react-native';
import { client, unwrap } from '../lib/supabase';
import { Icon } from './ui';
import { useTheme } from '../theme/ThemeProvider';
import { useState } from 'react';
export function FoodImage({
  path,
  uri,
  style,
}: {
  path?: string | null;
  uri?: string;
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  const signed = useQuery({
    queryKey: ['image', path],
    queryFn: async () =>
      unwrap(await client().storage.from('food-images').createSignedUrl(path!, 3600)).signedUrl,
    enabled: !!path && !uri,
    staleTime: 45 * 60000,
    gcTime: 50 * 60000,
    retry: 1,
  });
  const source = uri ?? signed.data;
  return (
    <View
      style={[
        {
          backgroundColor: colors.accentSoft,
          overflow: 'hidden',
          height: 210,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      {source && !failed ? (
        <Image
          source={{ uri: source }}
          onError={() => setFailed(true)}
          onLoad={() => setFailed(false)}
          style={{ width: '100%', height: '100%' }}
          contentFit="cover"
          transition={200}
          cachePolicy="memory-disk"
        />
      ) : (
        <Icon name="restaurant-outline" size={42} color={colors.accent} />
      )}
    </View>
  );
}
