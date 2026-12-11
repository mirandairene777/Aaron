import { Image, View } from 'react-native';
import colors from '../lib/colors.json';

export function IreneAvatar({ size = 56 }: { size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1,
      borderColor: colors.primary, overflow: 'hidden', backgroundColor: colors.background }}>
      <Image accessibilityLabel="Irene" resizeMode="cover"
        source={require('../assets/images/irene-bear.png')}
        style={{ width: '125%', height: '125%', alignSelf: 'center', marginTop: -size / 8 }} />
    </View>
  );
}
