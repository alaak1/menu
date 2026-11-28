import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
export const palettes = {
  light: {
    bg: '#F7F5EF',
    surface: '#FFFFFF',
    surfaceAlt: '#EFEDE4',
    text: '#272D24',
    muted: '#69705F',
    accent: '#586B36',
    accentSoft: '#E8EDDC',
    border: '#E1E2D7',
    danger: '#AC4236',
    white: '#FFFFFF',
    warm: '#C47A4D',
  },
  dark: {
    bg: '#191D18',
    surface: '#232922',
    surfaceAlt: '#2C3429',
    text: '#F4F2E9',
    muted: '#ABB4A3',
    accent: '#B4C98C',
    accentSoft: '#34412B',
    border: '#3D4638',
    danger: '#FF9F92',
    white: '#192016',
    warm: '#DFAB7B',
  },
};
export type Colors = typeof palettes.light;
export type ThemeMode = 'system' | 'light' | 'dark';
const Context = createContext({
  colors: palettes.light,
  dark: false,
  mode: 'system' as ThemeMode,
  setMode: (_mode: ThemeMode) => {},
});
export function ThemeProvider({ children }: PropsWithChildren) {
  const system = useColorScheme();
  const [mode, setValue] = useState<ThemeMode>('system');
  useEffect(() => {
    void AsyncStorage.getItem('home-menu:theme')
      .then((v) => {
        if (v === 'light' || v === 'dark' || v === 'system') setValue(v);
      })
      .catch(() => {});
  }, []);
  const dark = mode === 'dark' || (mode === 'system' && system === 'dark');
  function setMode(value: ThemeMode) {
    setValue(value);
    void AsyncStorage.setItem('home-menu:theme', value).catch(() => {});
  }
  return (
    <Context.Provider
      value={{ colors: dark ? palettes.dark : palettes.light, dark, mode, setMode }}
    >
      {children}
    </Context.Provider>
  );
}
export const useTheme = () => useContext(Context);
export const tokens = { radius: 24, gap: 16, page: 24, maxWidth: 1080 };
