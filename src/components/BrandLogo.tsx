import { Image } from 'expo-image';

export function BrandLogo({ size = 56 }: { size?: number }) {
  return (
    <Image
      source={require('../../assets/logo.png')}
      style={{ width: size, height: size }}
      contentFit="contain"
      accessibilityLabel="MenuNest logo"
    />
  );
}
